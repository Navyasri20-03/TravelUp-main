// In booking.js
document.addEventListener('DOMContentLoaded', () => {
    const API_BASE_URL = `${window.location.protocol}//${window.location.hostname}:3000/api`;
    const WS_URL = `ws://${window.location.hostname}:3000`;
    const bookingDetails = JSON.parse(sessionStorage.getItem('currentBooking'));
    const bookingForm = document.getElementById('booking-form');

    const passengerCountSpan = document.getElementById('passenger-count');
    const addPassengerBtn = document.getElementById('add-passenger-btn');
    const removePassengerBtn = document.getElementById('remove-passenger-btn');
    const passengerFormsContainer = document.getElementById('passenger-forms-container');

    const paymentModal = document.getElementById('payment-modal');
    const paymentAmountSpan = document.getElementById('payment-amount');
    const qrCodeContainer = document.getElementById('qr-code-container');
    const paymentTimerSpan = document.getElementById('payment-timer');
    const paymentStatusText = document.getElementById('payment-status-text');
    const cancelPaymentBtn = document.getElementById('cancel-payment-btn');

    let passengerCount = 1;
    let paymentTimerInterval;
    let paymentWebSocket;

    if (!bookingDetails) {
        alert('No booking details found. Redirecting to home.');
        window.location.href = '/index.html';
        return;
    }

    const updateBookingSummary = () => {
        const basePrice = parseFloat(bookingDetails.item.price.replace(/[₹,]/g, ''));
        const totalPrice = basePrice * passengerCount;
        const summaryContainer = document.getElementById('booking-summary');
        summaryContainer.innerHTML = `
            <h2 class="text-2xl font-bold border-b pb-3">Booking Summary</h2>
            <div><p class="text-gray-500 text-sm">Provider</p><p class="font-semibold text-lg">${bookingDetails.item.name}</p></div>
            <div><p class="text-gray-500 text-sm">From</p><p class="font-semibold">${bookingDetails.from}</p></div>
            <div><p class="text-gray-500 text-sm">To</p><p class="font-semibold">${bookingDetails.to}</p></div>
            <div><p class="text-gray-500 text-sm">Date</p><p class="font-semibold">${new Date(bookingDetails.date).toDateString()}</p></div>
            <div class="border-t pt-4">
                <p class="text-gray-500 text-sm">Total Price (${passengerCount} Passenger${passengerCount > 1 ? 's' : ''})</p>
                <p class="font-bold text-2xl theme-text-orange">₹${totalPrice.toFixed(2)}</p>
            </div>
        `;
        paymentAmountSpan.textContent = `₹${totalPrice.toFixed(2)}`;
    };

    const renderPassengerForms = () => {
        let formsHTML = '';
        for (let i = 1; i <= passengerCount; i++) {
            formsHTML += `
                <div class="passenger-form-wrapper border-t pt-4">
                    <h3 class="text-lg font-semibold mb-3">Passenger ${i}</h3>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 passenger-form">
                        <div><label class="block text-sm font-medium text-gray-700">Full Name</label><input type="text" data-field="name" class="form-input" required></div>
                        <div><label class="block text-sm font-medium text-gray-700">Gender</label><select data-field="gender" class="form-input" required><option value="">Select</option><option value="Male">Male</option><option value="Female">Female</option><option value="Other">Other</option></select></div>
                        <div class="sm:col-span-2"><label class="block text-sm font-medium text-gray-700">Age</label><input type="number" data-field="age" class="form-input w-full sm:w-1/2" min="1" required></div>
                    </div>
                </div>`;
        }
        passengerFormsContainer.innerHTML = formsHTML;
        passengerCountSpan.textContent = passengerCount;
        removePassengerBtn.disabled = passengerCount <= 1;
        updateBookingSummary();
    };

    const startPaymentTimer = () => {
        let timeLeft = 300; // 5 minutes in seconds
        paymentTimerInterval = setInterval(() => {
            timeLeft--;
            const minutes = Math.floor(timeLeft / 60).toString().padStart(2, '0');
            const seconds = (timeLeft % 60).toString().padStart(2, '0');
            paymentTimerSpan.textContent = `${minutes}:${seconds}`;
            if (timeLeft <= 0) {
                closePaymentModal('timeout');
            }
        }, 1000);
    };

    const closePaymentModal = (reason = 'cancelled') => {
        clearInterval(paymentTimerInterval);
        if (paymentWebSocket) paymentWebSocket.close();
        paymentModal.classList.add('hidden');

        if (reason === 'timeout') {
            sessionStorage.setItem('bookingStatus', 'timeout');
            window.location.href = '/index.html';
        }
    };

    bookingForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const token = localStorage.getItem('authToken');
        if (!token) {
            showToast('You must be logged in to book.');
            return;
        }

        // --- Validate form before opening payment modal ---
        let isFormValid = true;
        document.querySelectorAll('.passenger-form input, .passenger-form select').forEach(input => {
            if (!input.checkValidity()) isFormValid = false;
        });
        if (!isFormValid || !document.getElementById('contact-email').checkValidity() || !document.getElementById('contact-phone').checkValidity()) {
            showToast('Please fill all required passenger and contact details before proceeding to payment.');
            return;
        }

        const basePrice = parseFloat(bookingDetails.item.price.replace(/[₹,]/g, ''));
        const totalPrice = basePrice * passengerCount;

        const passengerDetails = Array.from(document.querySelectorAll('.passenger-form')).map(form => {
            const passenger = {};
            form.querySelectorAll('input, select').forEach(input => {
                passenger[input.dataset.field] = input.value;
            });
            return passenger;
        });

        const bookingData = {
            token, // Send token to identify user on the backend
            booking_type: bookingDetails.searchType,
            travel_details: { ...bookingDetails.item, price: `₹${totalPrice.toFixed(2)}` },
            passenger_details: passengerDetails,
            travel_date: bookingDetails.date
        };

        try {
            // 1. Initiate payment session with the server
            const response = await fetch(`${API_BASE_URL}/payment/initiate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ bookingData })
            });
            const { paymentId } = await response.json();
            if (!paymentId) throw new Error('Could not create payment session.');

            // 2. Open modal and generate QR code
            const paymentUrl = `${window.location.protocol}//${window.location.hostname}:5500/payment.html?pid=${paymentId}&amount=${totalPrice}`;
            QRCode.toCanvas(document.createElement('canvas'), paymentUrl, { width: 224, margin: 1 }, (err, canvas) => {
                if (err) throw err;
                qrCodeContainer.innerHTML = '';
                qrCodeContainer.appendChild(canvas);
            });
            paymentModal.classList.remove('hidden');

            // 3. Start timer and WebSocket connection
            startPaymentTimer();
            paymentWebSocket = new WebSocket(`${WS_URL}?pid=${paymentId}`);

            paymentWebSocket.onmessage = (event) => {
                const data = JSON.parse(event.data);
                if (data.status === 'confirmed') {
                    paymentStatusText.textContent = 'Payment Confirmed! Redirecting...';
                    paymentStatusText.classList.add('text-green-600', 'font-bold');
                    sessionStorage.setItem('bookingStatus', 'success');
                    setTimeout(() => window.location.href = '/index.html', 2000);
                } else if (data.status === 'failed') {
                    showToast(data.error || 'Booking failed on the server.');
                    closePaymentModal();
                }
            };

        } catch (error) {
            showToast(`Error: ${error.message}`);
        }
    });

    // --- Event Listeners for passenger count and modal cancel ---
    addPassengerBtn.addEventListener('click', () => passengerCount < 5 ? (passengerCount++, renderPassengerForms()) : showToast('Maximum of 5 passengers allowed.'));
    removePassengerBtn.addEventListener('click', () => passengerCount > 1 ? (passengerCount--, renderPassengerForms()) : null);
    cancelPaymentBtn.addEventListener('click', () => closePaymentModal('cancelled'));

    // --- Initial page setup ---
    renderPassengerForms();
    updateBookingSummary();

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