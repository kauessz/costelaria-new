import { db, auth } from './firebase-init.js';
import { signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/9.15.0/firebase-auth.js";
import { collection, onSnapshot, query, orderBy, doc, updateDoc, setDoc, runTransaction, getDocs, where } from "https://www.gstatic.com/firebasejs/9.15.0/firebase-firestore.js";

// DOM Elements
const loginScreen = document.getElementById('login-screen');
const adminDashboard = document.getElementById('admin-dashboard');
const loginForm = document.getElementById('login-form');
const logoutButton = document.getElementById('logout-button');
const ordersList = document.getElementById('orders-list');
const loginError = document.getElementById('login-error');
const storeStatusToggle = document.getElementById('store-status-toggle');
const storeStatusText = document.getElementById('store-status-text');
const menuManagementList = document.getElementById('menu-management-list');
const confirmationModal = document.getElementById('confirmation-modal');

let allOrdersData = [];

// Verifica se o usuário está logado e tem permissão
onAuthStateChanged(auth, user => {
    // Security Check: Only allow the specific admin email
    if (user && user.email === 'costelariadef@gmail.com') {
        loginScreen.style.display = 'none';
        adminDashboard.style.display = 'block';
        initializeAppListeners();
    } else {
        loginScreen.style.display = 'flex';
        adminDashboard.style.display = 'none';
        // If a non-admin user is somehow logged in, log them out
        if (user) {
            signOut(auth);
        }
    }
});

// Login
loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    loginError.style.display = 'none';

    // Security Check: Block login attempts from non-admin emails upfront
    if (email !== 'costelariadef@gmail.com') {
        loginError.textContent = "Acesso negado. Este email não tem permissão.";
        loginError.style.display = 'block';
        return;
    }

    try {
        await signInWithEmailAndPassword(auth, email, password);
    } catch (error) {
        console.error("Login failed:", error.message);
        loginError.textContent = "Email ou senha inválidos. Tente novamente.";
        loginError.style.display = 'block';
    }
});

// Logout
logoutButton.addEventListener('click', async () => {
    await signOut(auth);
});

function initializeAppListeners() {
    const storeStatusRef = doc(db, "config", "storeStatus");
    onSnapshot(storeStatusRef, (docSnap) => {
        const status = docSnap.data();
        storeStatusToggle.checked = status.acceptingOrders;
        storeStatusText.textContent = status.acceptingOrders ? 'Pedidos Abertos' : 'Pedidos Encerrados';
        storeStatusText.className = status.acceptingOrders ? 'text-sm font-medium text-green-400' : 'text-sm font-medium text-red-400';
    });

    storeStatusToggle.addEventListener('change', async (e) => {
        await setDoc(storeStatusRef, { acceptingOrders: e.target.checked });
    });

    const menuItemsRef = collection(db, "menuItems");
    onSnapshot(query(menuItemsRef, orderBy("order")), (snapshot) => {
        menuManagementList.innerHTML = '';
        snapshot.forEach(docSnap => {
            const item = docSnap.data();
            const itemId = docSnap.id;
            const itemDiv = document.createElement('div');
            itemDiv.className = 'flex items-center justify-between p-3 bg-gray-800/50 rounded-lg';
            itemDiv.innerHTML = `
                <div class="flex flex-col">
                   <span class="text-white">${item.name}</span>
                   <input type="number" value="${item.stock || 0}" onchange="window.updateItemStock('${itemId}', this.value)" class="bg-gray-700 text-white text-xs rounded w-20 p-1 mt-1" placeholder="Stock">
                </div>
                <label class="switch">
                    <input type="checkbox" onchange="window.updateItemAvailability('${itemId}', this.checked)" ${item.isAvailable ? 'checked' : ''}>
                    <span class="slider"></span>
                </label>
            `;
            menuManagementList.appendChild(itemDiv);
        });
    });
    
    fetchOrders();
}

function fetchOrders() {
    const q = query(collection(db, "pedidos"), orderBy("createdAt", "desc"));
    onSnapshot(q, (snapshot) => {
        allOrdersData = [];
        snapshot.forEach(doc => allOrdersData.push({id: doc.id, ...doc.data()}));
        renderOrders(allOrdersData);
        generateReports(allOrdersData);
    });
}

function renderOrders(orders) {
    ordersList.innerHTML = orders.length === 0 ? `<p class="text-center text-gray-400">Nenhum pedido encontrado.</p>` : '';
    orders.forEach(order => {
        const orderId = order.id;
        const orderCard = document.createElement('div');
        orderCard.className = 'bg-gray-800/50 border border-gray-700 rounded-lg p-5';
        const itemsHtml = order.items.map(item => `<li>${item.quantity}x ${item.name}</li>`).join('');
        const finalPriceHtml = order.finalPrice ? `R$ ${order.finalPrice.toFixed(2)}` : `~ R$ ${order.totalEstimated.toFixed(2)}`;
        const scheduleHtml = order.schedule ? `Agendado para: <strong>${order.schedule.day} às ${order.schedule.time}</strong>` : `<strong>Agendamento não informado</strong>`;
        const actionsHtml = `
            <div class="flex flex-wrap gap-2 mt-4">
                ${order.status === 'Pendente' ? `<button onclick="window.openConfirmationModal('${orderId}')" class="text-xs bg-yellow-600 hover:bg-yellow-700 text-white font-bold py-1 px-3 rounded">Confirmar Valor</button>` : ''}
                ${order.status === 'Confirmado' || order.status === 'Pronto' ? `<button onclick="window.notifyCustomer('${orderId}')" class="text-xs bg-blue-600 hover:bg-blue-700 text-white font-bold py-1 px-3 rounded">Notificar Cliente</button>` : ''}
                <button onclick="window.printOrder('${orderId}')" class="text-xs bg-gray-600 hover:bg-gray-700 text-white font-bold py-1 px-3 rounded">Imprimir</button>
            </div>`;
        orderCard.innerHTML = `
            <div class="md:flex justify-between items-start">
                <div>
                    <p class="text-xs text-gray-400">Pedido #${orderId.substring(0, 6)}</p>
                    <p class="font-bold text-lg text-white">${order.customer.name}</p>
                    <p class="text-sm brand-color">${order.customer.phone}</p>
                    <p class="text-sm text-gray-300 mt-2">${scheduleHtml}</p>
                </div>
                <div class="mt-4 md:mt-0 md:text-right">
                    <p class="font-semibold text-lg">${finalPriceHtml}</p>
                    <div class="mt-2">
                        <select onchange="window.updateOrderStatus('${orderId}', this.value)" class="text-sm rounded-md px-2 py-1 border-0 focus:ring-2 focus:ring-brand-color status-${order.status.toLowerCase()}">
                            <option value="Pendente" ${order.status === 'Pendente' ? 'selected' : ''}>Pendente</option>
                            <option value="Confirmado" ${order.status === 'Confirmado' ? 'selected' : ''}>Confirmado</option>
                            <option value="Pronto" ${order.status === 'Pronto' ? 'selected' : ''}>Pronto</option>
                            <option value="Finalizado" ${order.status === 'Finalizado' ? 'selected' : ''}>Finalizado</option>
                        </select>
                    </div>
                </div>
            </div>
            <div class="mt-4 pt-4 border-t border-gray-700">
                <p class="font-semibold mb-2">Itens:</p>
                <ul class="list-disc list-inside text-gray-300 text-sm space-y-1">${itemsHtml}</ul>
                ${actionsHtml}
            </div>`;
        ordersList.appendChild(orderCard);
    });
}

function generateReports(orders) {
    const finishedOrders = orders.filter(order => order.status === 'Finalizado' && order.finalPrice);
    const totalSales = finishedOrders.reduce((sum, order) => sum + order.finalPrice, 0);
    document.getElementById('sales-summary').innerHTML = `
        <div class="border-b border-gray-700 pb-2">
            <p class="font-semibold text-white">Vendas Totais</p>
            <p class="text-2xl brand-color font-bold">R$ ${totalSales.toFixed(2)}</p>
            <p class="text-xs text-gray-400">${finishedOrders.length} pedidos finalizados</p>
        </div>`;

    const productCounts = {};
    finishedOrders.forEach(order => {
        order.items.forEach(item => {
            productCounts[item.name] = (productCounts[item.name] || 0) + item.quantity;
        });
    });
    const sortedProducts = Object.entries(productCounts).sort(([,a],[,b]) => b-a);
    let topProductsHtml = '<p class="font-semibold text-white mt-4">Produtos Mais Vendidos</p><ul class="text-sm space-y-1">';
    sortedProducts.slice(0, 5).forEach(([name, count]) => {
        topProductsHtml += `<li class="flex justify-between"><span>${name}</span> <strong>${count} un.</strong></li>`;
    });
    topProductsHtml += '</ul>';
    document.getElementById('top-products').innerHTML = topProductsHtml;

    const customerData = {};
    finishedOrders.forEach(order => {
        const phone = order.customer.phone;
        if (!customerData[phone]) {
            customerData[phone] = { name: order.customer.name, count: 0, total: 0 };
        }
        customerData[phone].count++;
        customerData[phone].total += order.finalPrice;
    });
    const sortedCustomers = Object.values(customerData).sort((a,b) => b.count - a.count);
    let topCustomersHtml = '<ul class="text-sm space-y-2">';
    sortedCustomers.slice(0, 5).forEach(customer => {
        topCustomersHtml += `<li class="border-b border-gray-700/50 pb-1">
            <p class="font-semibold text-white">${customer.name}</p>
            <p class="text-xs text-gray-400">${customer.count} pedidos - Total: R$ ${customer.total.toFixed(2)}</p>
        </li>`;
    });
    topCustomersHtml += '</ul>';
    document.getElementById('customers-section').innerHTML = topCustomersHtml;
}

window.updateOrderStatus = async (orderId, newStatus) => {
    await updateDoc(doc(db, "pedidos", orderId), { status: newStatus });
};

window.updateItemAvailability = async (itemId, isAvailable) => {
    await updateDoc(doc(db, "menuItems", itemId), { isAvailable: isAvailable });
};

window.updateItemStock = async (itemId, stock) => {
    const stockValue = parseInt(stock, 10);
    if (!isNaN(stockValue)) {
        await updateDoc(doc(db, "menuItems", itemId), { stock: stockValue });
    }
};

window.openConfirmationModal = (orderId) => {
    confirmationModal.style.display = 'flex';
    document.getElementById('submit-confirm-button').onclick = () => confirmOrder(orderId);
    document.getElementById('cancel-confirm-button').onclick = () => confirmationModal.style.display = 'none';
};

async function confirmOrder(orderId) {
    const order = allOrdersData.find(o => o.id === orderId);
    if (!order) return;
    const finalPrice = parseFloat(document.getElementById('final-price-input').value);
    if (isNaN(finalPrice) || finalPrice <= 0) {
        alert("Por favor, insira um valor final válido.");
        return;
    }
    const orderRef = doc(db, "pedidos", orderId);
    try {
        await runTransaction(db, async (transaction) => {
            transaction.update(orderRef, { status: "Confirmado", finalPrice: finalPrice });
            for (const item of order.items) {
                const q = query(collection(db, "menuItems"), where("name", "==", item.name));
                const snapshot = await getDocs(q);
                if (!snapshot.empty) {
                    const menuItemDoc = snapshot.docs[0];
                    const menuItemRef = doc(db, "menuItems", menuItemDoc.id);
                    const currentStock = menuItemDoc.data().stock || 0;
                    const newStock = currentStock - item.quantity;
                    transaction.update(menuItemRef, { stock: newStock });
                }
            }
        });
        confirmationModal.style.display = 'none';
        document.getElementById('final-price-input').value = '';
        notifyCustomer(orderId);
    } catch (error) {
        console.error("Erro na transação: ", error);
        alert("Ocorreu um erro ao confirmar o pedido.");
    }
}

window.notifyCustomer = (orderId) => {
    const order = allOrdersData.find(o => o.id === orderId);
    if (!order) return;
    const { customer, status, finalPrice, schedule } = order;
    const { name: customerName, phone: customerPhone } = customer;
    const { day, time } = schedule || {};
    let message = '';
    if (status === 'Confirmado') {
        message = `Olá, ${customerName}! O seu pedido da Costelaria foi confirmado! O valor final, após a pesagem, ficou em R$ ${finalPrice.toFixed(2)}. Entraremos em contacto quando estiver pronto para ser retirado.`;
    } else if (status === 'Pronto') {
        message = `Olá, ${customerName}! O seu pedido da Costelaria já está pronto para ser retirado! O valor final é R$ ${finalPrice.toFixed(2)}. Esperamos por si no horário agendado: ${day} às ${time}.`;
    }
    const encodedMessage = encodeURIComponent(message);
    window.open(`https://wa.me/55${customerPhone}?text=${encodedMessage}`, '_blank');
};

window.printOrder = (orderId) => {
    const order = allOrdersData.find(o => o.id === orderId);
    if (!order) return;
    const itemsHtml = order.items.map(item => `<li>${item.quantity}x ${item.name}</li>`).join('');
    const finalPriceHtml = order.finalPrice ? `R$ ${order.finalPrice.toFixed(2)}` : `~ R$ ${order.totalEstimated.toFixed(2)}`;
    const scheduleHtml = order.schedule ? `Agendado para: <strong>${order.schedule.day} às ${order.schedule.time}</strong>` : `<strong>Agendamento não informado</strong>`;
    const printContent = `<h1>Pedido #${order.id.substring(0, 6)}</h1><hr><h2>Cliente: ${order.customer.name}</h2><p>Telefone: ${order.customer.phone}</p><p>${scheduleHtml}</p><hr><h3>Itens:</h3><ul>${itemsHtml}</ul><hr><h2>Total: ${finalPriceHtml}</h2>`;
    const printWindow = window.open('', '', 'height=600,width=800');
    printWindow.document.write('<html><head><title>Pedido</title><style>body{font-family:sans-serif}h1,h2,p{margin:0 0 .5rem}ul{padding-left:1.5rem}</style></head><body>');
    printWindow.document.write(printContent);
    printWindow.document.write('</body></html>');
    printWindow.document.close();
    printWindow.print();
};