// In payment.js
document.addEventListener('DOMContentLoaded', () => {
    const API_BASE_URL = `${window.location.protocol}//${window.location.hostname}:3000/api`;
    const params = new URLSearchParams(window.location.search);
    const paymentId = params.get('pid');
    const amount = params.get('amount');

    const amountDisplay = document.getElementById('payment-amount');
    const confirmBtn = document.getElementById('confirm-payment-btn');
    const cancelBtn = document.getElementById('cancel-payment-btn');
    
    // --- START: NEW CHANGES ---
    const mainContent = document.querySelector('main');
    const successModal = document.getElementById('success-modal');
    // --- END: NEW CHANGES ---


    if (!paymentId || !amount) {
        amountDisplay.textContent = 'Error';
        showToast('Invalid payment details.');
        confirmBtn.disabled = true;
        return;
    }

    amountDisplay.textContent = `₹${parseFloat(amount).toFixed(2)}`;

    confirmBtn.addEventListener('click', async () => {
        try {
            const response = await fetch(`${API_BASE_URL}/payment/confirm`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ paymentId })
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || 'Payment confirmation failed.');
            
            // --- START: NEW CHANGES ---
            // Hide the main form and show the success modal
            mainContent.classList.add('hidden');
            successModal.classList.remove('hidden');

            // Trigger the entrance animation
            setTimeout(() => {
                successModal.querySelector('.bg-white').classList.remove('scale-95');
            }, 10);

            // Set a timer to automatically close the window after 5 seconds
            setTimeout(() => {
                window.close();
            }, 5000);
            // --- END: NEW CHANGES ---
            
        } catch (error) {
            showToast(`Error: ${error.message}`);
        }
    });

    cancelBtn.addEventListener('click', () => window.close());

    // --- Toast Function ---
    const showToast = (message, type = 'error') => {
        const container = document.getElementById('toast-container');
        const toast = document.createElement('div');
        toast.className = `toast ${type === 'success' ? 'toast-success' : 'toast-error'}`;
        toast.innerHTML = `<div class="message">${message}</div>`;
        container.appendChild(toast);
        setTimeout(() => {
            toast.classList.add('fade-out');
            toast.addEventListener('animationend', () => toast.remove());
        }, 4000);
    };
});