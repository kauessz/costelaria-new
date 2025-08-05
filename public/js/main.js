import { db, auth } from './firebase-init.js';
import { collection, doc, onSnapshot, addDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/9.15.0/firebase-firestore.js";
import { createUserWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/9.15.0/firebase-auth.js";

// --- STATE MANAGEMENT ---
let cart = [];
window.cart = cart;
window.isStoreOpen = true;
window.menuItemsData = [];

// --- DOM ELEMENTS ---
const storeClosedMessage = document.getElementById('store-closed-message');
const meatsContainer = document.getElementById('menu-items-container');
const accompanimentsContainer = document.getElementById('accompaniments-container');
const cartContainer = document.getElementById('cart-container');
const cartItemsContainer = document.getElementById('cart-items');
const cartTotalContainer = document.getElementById('cart-total');
const emptyCartMessage = document.getElementById('empty-cart-message');
const cartFooter = document.getElementById('cart-footer');
const cartItemCount = document.getElementById('cart-item-count');
const warningModal = document.getElementById('warning-modal');
const imageModal = document.getElementById('image-modal');
const createAccountToggle = document.getElementById('create-account-toggle');
const accountFields = document.getElementById('account-fields');
const accountToggleContainer = document.getElementById('account-toggle-container');
const loginLink = document.getElementById('login-link');
const userInfo = document.getElementById('user-info');
const userNameSpan = document.getElementById('user-name');
const logoutButton = document.getElementById('logout-button');


// --- EVENT LISTENERS ---
createAccountToggle.addEventListener('change', function() {
    accountFields.style.display = this.checked ? 'block' : 'none';
});

logoutButton.addEventListener('click', async () => {
    await signOut(auth);
});


// --- FIREBASE LISTENERS ---
onAuthStateChanged(auth, user => {
    if (user) {
        // User is logged in
        loginLink.style.display = 'none';
        userInfo.style.display = 'flex';
        userNameSpan.textContent = user.email.split('@')[0]; // Display part of the email as name
        
        // Hide account creation in cart if user is logged in
        accountToggleContainer.style.display = 'none';
        createAccountToggle.checked = false;
        accountFields.style.display = 'none';

        // Pre-fill email if available
        const customerEmailInput = document.getElementById('customer-email');
        if (customerEmailInput) {
            customerEmailInput.value = user.email;
            customerEmailInput.disabled = true;
        }

    } else {
        // User is logged out
        loginLink.style.display = 'flex';
        userInfo.style.display = 'none';
        userNameSpan.textContent = '';
        
        // Show account creation in cart
        accountToggleContainer.style.display = 'block';
        const customerEmailInput = document.getElementById('customer-email');
        if (customerEmailInput) {
            customerEmailInput.value = '';
            customerEmailInput.disabled = false;
        }
    }
});


onSnapshot(doc(db, "config", "storeStatus"), (docSnap) => {
    const storeStatus = docSnap.data();
    window.isStoreOpen = storeStatus.acceptingOrders;
    storeClosedMessage.style.display = window.isStoreOpen ? 'none' : 'block';
    if(window.menuItemsData) {
        renderMenu(window.menuItemsData);
    }
});

onSnapshot(collection(db, "menuItems"), (snapshot) => {
    const items = [];
    snapshot.forEach(doc => items.push({ id: doc.id, ...doc.data() }));
    window.menuItemsData = items;
    renderMenu(items);
});

// --- CART LOGIC ---
window.addToCart = function(buttonElement, itemName, estimatedPrice, itemType) {
    if (!window.isStoreOpen) {
        showModal("Desculpe, não estamos aceitando pedidos no momento.");
        return;
    }
    const originalText = buttonElement.innerHTML;
    const existingItem = cart.find(item => item.name === itemName);
    if (existingItem) {
        existingItem.quantity++;
    } else {
        cart.push({ id: 'item_' + Date.now() + Math.random(), name: itemName, price: estimatedPrice, type: itemType, quantity: 1 });
    }
    buttonElement.innerHTML = '✔️ Adicionado!';
    buttonElement.classList.replace('bg-brand-color/80', 'bg-green-600');
    setTimeout(() => {
        buttonElement.innerHTML = originalText;
        buttonElement.classList.replace('bg-green-600', 'bg-brand-color/80');
    }, 1500);
    toggleCart(true);
    renderCart();
}

window.renderCart = function() {
    let total = 0;
    let totalItems = 0;
    
    if (cart.length === 0) {
        emptyCartMessage.style.display = 'block';
        cartItemsContainer.style.display = 'none';
        cartFooter.style.display = 'none';
        cartItemCount.textContent = '0';
        return;
    }
    
    emptyCartMessage.style.display = 'none';
    cartItemsContainer.style.display = 'block';
    cartFooter.style.display = 'block';
    cartItemsContainer.innerHTML = '';

    cart.forEach(item => {
        const itemTotal = item.price * item.quantity;
        total += itemTotal;
        totalItems += item.quantity;
        const itemDiv = document.createElement('div');
        itemDiv.className = 'flex justify-between items-center text-white cart-item-enter';
        itemDiv.innerHTML = `
            <div class="flex-grow pr-2">
                <span class="font-semibold">${item.quantity}x</span> ${item.name}
            </div>
            <div class="flex items-center gap-3">
                 <button onclick="updateQuantity('${item.id}', -1)" class="bg-gray-700 w-6 h-6 rounded-full">-</button>
                 <button onclick="updateQuantity('${item.id}', 1)" class="bg-gray-700 w-6 h-6 rounded-full">+</button>
            </div>
            <p class="font-semibold w-24 text-right">~ R$ ${itemTotal.toFixed(2)}</p>
        `;
        cartItemsContainer.appendChild(itemDiv);
    });
    cartTotalContainer.textContent = `R$ ${total.toFixed(2)}`;
    cartItemCount.textContent = totalItems;
}

window.updateQuantity = function(itemId, change) {
    const item = cart.find(item => item.id === itemId);
    if (item) {
        item.quantity += change;
        if (item.quantity <= 0) {
            cart = cart.filter(cartItem => cartItem.id !== itemId);
        }
    }
    renderCart();
}

// --- ORDER SUBMISSION ---
window.saveAndSendOrder = async function() {
    const customerName = document.getElementById('customer-name').value;
    const customerPhone = document.getElementById('customer-phone').value;
    const consentChecked = document.getElementById('lgpd-consent').checked;
    const deliveryDay = document.querySelector('input[name="day"]:checked');
    const deliveryTime = document.getElementById('delivery-time').value;
    const createAccount = document.getElementById('create-account-toggle').checked;
    const currentUser = auth.currentUser;

    if (!customerName || !customerPhone || !deliveryDay || !deliveryTime || !consentChecked) {
        showModal("Por favor, preencha todos os campos e aceite os termos.");
        return;
    }
    if (cart.length === 0) {
        showModal("Seu carrinho está vazio.");
        return;
    }

    const orderData = {
        customer: { name: customerName, phone: customerPhone },
        items: cart,
        schedule: { day: deliveryDay.value, time: deliveryTime },
        totalEstimated: cart.reduce((sum, item) => sum + (item.price * item.quantity), 0),
        status: "Pendente",
        createdAt: serverTimestamp()
    };

    if (currentUser) {
        orderData.customer.email = currentUser.email;
        orderData.customer.uid = currentUser.uid;
    } else if (createAccount) {
        const email = document.getElementById('customer-email').value;
        const password = document.getElementById('customer-password').value;
        if (!email || password.length < 6) {
            showModal("Para criar uma conta, preencha um email válido e uma senha com no mínimo 6 caracteres.");
            return;
        }
        try {
            const userCredential = await createUserWithEmailAndPassword(auth, email, password);
            const user = userCredential.user;
            orderData.customer.email = user.email;
            orderData.customer.uid = user.uid;
        } catch (error) {
            if (error.code === 'auth/email-already-in-use') {
                showModal("Este email já está cadastrado. Faça o login na Área do Cliente ou use outro email.");
            } else {
                showModal("Ocorreu um erro ao criar a sua conta. Verifique os dados e tente novamente.");
            }
            return;
        }
    }

    try {
        await addDoc(collection(db, "pedidos"), orderData);
        requestQuote();
        cart = [];
        renderCart();
        toggleCart(false);
        showModal("Pedido enviado com sucesso! Entraremos em contato pelo WhatsApp para confirmar os detalhes.");
    } catch (e) {
        console.error("Erro ao salvar o pedido: ", e);
        showModal("Ocorreu um erro ao salvar seu pedido.");
    }
};

function requestQuote() {
    const phoneNumber = '5513997898957'; 
    const customerName = document.getElementById('customer-name').value;
    const deliveryDay = document.querySelector('input[name="day"]:checked').value;
    const deliveryTime = document.getElementById('delivery-time').value;
    let message = `Olá! Meu nome é *${customerName}* e gostaria de um orçamento para o seguinte pedido:\n\n`;
    let total = 0;
    cart.forEach(item => {
        message += `*${item.quantity}x* - ${item.name}\n`;
        total += item.price * item.quantity;
    });
    message += `\n*Total Estimado:* ~R$ ${total.toFixed(2)}\n----------------------------------\n*Agendamento para Retirada:*\n*Dia:* ${deliveryDay}\n*Horário:* ${deliveryTime}\n\nAguardo a confirmação do peso e valor final. Obrigado!`;
    const encodedMessage = encodeURIComponent(message);
    window.open(`https://wa.me/${phoneNumber}?text=${encodedMessage}`, '_blank');
}

// --- UI FUNCTIONS ---
window.showModal = function(message) {
    document.getElementById('modal-message').textContent = message;
    warningModal.style.display = 'flex';
}
window.closeModal = function() {
    warningModal.style.display = 'none';
}
window.toggleCart = function(forceState) {
    if (typeof forceState === 'boolean') {
        cartContainer.classList.toggle('active', forceState);
    } else {
        cartContainer.classList.toggle('active');
    }
}
window.updateDeliveryTimes = function() {
    const day = document.querySelector('input[name="day"]:checked').value;
    const timeSelect = document.getElementById('delivery-time');
    timeSelect.innerHTML = '';
    timeSelect.disabled = false;
    let times = (day === 'Sábado') 
        ? ['11:30', '12:00', '12:30', '13:00', '13:30', '14:00', '14:30', '15:00'] 
        : ['11:30', '12:00', '12:30', '13:00'];
    times.forEach(time => {
        const option = document.createElement('option');
        option.value = time;
        option.textContent = time;
        timeSelect.appendChild(option);
    });
}

// --- DYNAMIC MENU RENDERING ---
window.renderMenu = function(items) {
    meatsContainer.innerHTML = '';
    accompanimentsContainer.innerHTML = '';
    items.sort((a, b) => a.order - b.order).forEach(item => {
        const isAvailable = item.isAvailable && window.isStoreOpen;
        const buttonHtml = isAvailable
            ? `<button onclick="addToCart(this, '${item.name.replace(/'/g, "\\'")}', ${item.estimatedPrice}, '${item.type}')" class="bg-brand-color/80 text-white px-4 py-2 rounded-md hover:bg-brand-color transition-all duration-300 text-sm font-semibold">${item.buttonText}</button>`
            : `<span class="bg-gray-700 text-gray-400 px-4 py-2 rounded-md text-sm font-semibold cursor-not-allowed">Esgotado</span>`;

        if (item.type === 'carne') {
            meatsContainer.innerHTML += `
                <div class="md:flex gap-8 items-center mb-12">
                    <div class="w-full md:w-56 flex-shrink-0 cursor-pointer" onclick="showImageModal('${item.imageUrl}', '${item.name.replace(/'/g, "\\'")}', ${item.price}, ${item.estimatedPrice}, '${item.type}', '${item.buttonText}')">
                        <img src="${item.imageUrl}" alt="${item.name}" class="w-full h-48 object-cover rounded-lg mb-4 md:mb-0 transform hover:scale-105 transition-transform duration-300">
                    </div>
                    <div class="flex-grow">
                        <h3 class="text-2xl font-semibold text-gray-100">${item.name}</h3>
                        <p class="text-gray-400 text-sm mt-2">${item.description1}</p>
                        <p class="text-gray-400 text-sm mt-1">${item.description2}</p>
                        <p class="text-lg font-semibold brand-color mt-3">R$ ${item.price.toFixed(2)} <span class="text-sm text-gray-400 font-normal">/ kg (peso cru)</span></p>
                        <div class="mt-4">${buttonHtml}</div>
                    </div>
                </div>`;
        } else {
            accompanimentsContainer.innerHTML += `
                <div class="flex justify-between items-center gap-4 border-b-2 border-dashed brand-border pb-4">
                     <h3 class="text-xl font-semibold text-gray-100 cursor-pointer hover:text-brand-color" onclick="showImageModal('https://placehold.co/600x400/2d2d2d/c58d5f?text=${encodeURIComponent(item.name)}', '${item.name.replace(/'/g, "\\'")}', ${item.price}, ${item.estimatedPrice}, '${item.type}', '${item.buttonText}')">${item.name}</h3>
                    <div class="text-right">
                        <p class="text-lg font-medium brand-color">R$ ${item.price.toFixed(2)}<span class="text-sm text-gray-400"> / kg</span></p>
                        <div class="mt-2">${buttonHtml.replace('px-4 py-2', 'px-3 py-1')}</div>
                    </div>
                </div>`;
        }
    });
}

// --- IMAGE MODAL FUNCTIONS ---
window.showImageModal = function(imageUrl, itemName, itemPrice, estimatedPrice, itemType, buttonText) {
    document.getElementById('modal-image').src = imageUrl;
    document.getElementById('modal-item-name').textContent = itemName;
    let priceText = (itemType === 'carne') ? `/ kg (peso cru)` : `/ kg`;
    document.getElementById('modal-item-price').textContent = `R$ ${itemPrice.toFixed(2)} ${priceText}`;
    const buttonContainer = document.getElementById('modal-add-button-container');
    buttonContainer.innerHTML = `<button onclick="addToCartFromModal('${itemName.replace(/'/g, "\\'")}', ${estimatedPrice}, '${itemType}')" class="w-full bg-brand-color/80 text-white px-4 py-3 rounded-md hover:bg-brand-color transition-all duration-300 font-semibold">${buttonText}</button>`;
    imageModal.style.display = 'flex';
}
window.closeImageModal = function() {
    imageModal.style.display = 'none';
}
window.addToCartFromModal = function(itemName, estimatedPrice, itemType) {
    if (!window.isStoreOpen) {
        showModal("Desculpe, não estamos aceitando pedidos no momento.");
        return;
    }
    const existingItem = cart.find(item => item.name === itemName);
    if (existingItem) {
        existingItem.quantity++;
    } else {
        cart.push({ id: 'item_' + Date.now() + Math.random(), name: itemName, price: estimatedPrice, type: itemType, quantity: 1 });
    }
    toggleCart(true);
    renderCart();
    closeImageModal();
    showModal(`${itemName} foi adicionado ao seu carrinho!`);
}