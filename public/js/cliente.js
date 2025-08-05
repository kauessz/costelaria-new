import { db, auth } from './firebase-init.js';
import { signInWithEmailAndPassword, onAuthStateChanged, signOut, sendPasswordResetEmail } from "https://www.gstatic.com/firebasejs/9.15.0/firebase-auth.js";
import { collection, onSnapshot, query, where, orderBy } from "https://www.gstatic.com/firebasejs/9.15.0/firebase-firestore.js";

// DOM Elements
const loginScreen = document.getElementById('login-screen');
const customerDashboard = document.getElementById('customer-dashboard');
const loginForm = document.getElementById('login-form');
const logoutButton = document.getElementById('logout-button');
const ordersList = document.getElementById('orders-list');
const loginError = document.getElementById('login-error');
const loginSuccess = document.getElementById('login-success');
const forgotPasswordLink = document.getElementById('forgot-password-link');

// Auth state listener
onAuthStateChanged(auth, user => {
    if (user) {
        loginScreen.style.display = 'none';
        customerDashboard.style.display = 'block';
        fetchCustomerOrders(user.email);
    } else {
        loginScreen.style.display = 'flex';
        customerDashboard.style.display = 'none';
    }
});

// Login
loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    loginError.style.display = 'none';
    loginSuccess.style.display = 'none';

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

// Forgot Password
forgotPasswordLink.addEventListener('click', async (e) => {
    e.preventDefault();
    const email = document.getElementById('email').value;
    if (!email) {
        loginError.textContent = "Por favor, insira o seu email no campo acima e clique em 'Esqueceu a senha?' novamente.";
        loginError.style.display = 'block';
        return;
    }

    try {
        await sendPasswordResetEmail(auth, email);
        loginError.style.display = 'none';
        loginSuccess.textContent = `Um email de recuperação foi enviado para ${email}. Verifique a sua caixa de entrada.`;
        loginSuccess.style.display = 'block';
    } catch (error) {
        console.error("Password reset failed:", error.message);
        loginSuccess.style.display = 'none';
        loginError.textContent = "Não foi possível enviar o email de recuperação. Verifique se o email está correto.";
        loginError.style.display = 'block';
    }
});


// Fetch and display customer orders in real-time
function fetchCustomerOrders(customerEmail) {
    const q = query(
        collection(db, "pedidos"), 
        where("customer.email", "==", customerEmail), 
        orderBy("createdAt", "desc")
    );
    
    onSnapshot(q, (snapshot) => {
        if (snapshot.empty) {
            ordersList.innerHTML = `<p class="text-center text-gray-400">Você ainda não fez nenhum pedido com esta conta.</p>`;
            return;
        }

        ordersList.innerHTML = '';
        snapshot.forEach(docSnap => {
            const order = docSnap.data();
            const orderId = docSnap.id;
            const orderCard = document.createElement('div');
            orderCard.className = 'bg-gray-800/50 border border-gray-700 rounded-lg p-5';
            
            const itemsHtml = order.items.map(item => `<li>${item.quantity}x ${item.name}</li>`).join('');
            const finalPriceHtml = order.finalPrice ? `R$ ${order.finalPrice.toFixed(2)}` : `~ R$ ${order.totalEstimated.toFixed(2)}`;
            const scheduleHtml = order.schedule 
                ? `Agendado para: <strong>${order.schedule.day} às ${order.schedule.time}</strong>`
                : `<strong>Agendamento não informado</strong>`;

            orderCard.innerHTML = `
                <div class="md:flex justify-between items-start">
                    <div>
                        <p class="text-xs text-gray-400">Pedido #${orderId.substring(0, 6)}</p>
                        <p class="text-sm text-gray-300 mt-2">${scheduleHtml}</p>
                    </div>
                    <div class="mt-4 md:mt-0 md:text-right">
                        <p class="font-semibold text-lg">${finalPriceHtml}</p>
                        <div class="mt-2">
                           <span class="text-sm rounded-md px-2 py-1 status-${order.status.toLowerCase()}">${order.status}</span>
                        </div>
                    </div>
                </div>
                <div class="mt-4 pt-4 border-t border-gray-700">
                    <p class="font-semibold mb-2">Itens:</p>
                    <ul class="list-disc list-inside text-gray-300 text-sm space-y-1">${itemsHtml}</ul>
                </div>
            `;
            ordersList.appendChild(orderCard);
        });
    });
}