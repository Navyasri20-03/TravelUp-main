document.addEventListener('DOMContentLoaded', () => {

    const scroll = new SmoothScroll('a[href*="#"]', {
        speed: 1000,
        speedAsDuration: true,
        easing: 'easeInOutCubic'
    });

    // --- State & API ---
    let currentGeneratedPlan = null; // To hold the latest generated plan
    const API_BASE_URL = `${window.location.protocol}//${window.location.hostname}:3000/api`;
    const GEMINI_API_URL = `${window.location.protocol}//${window.location.hostname}:3000/api/gemini`;

    // --- Date Pickers ---
    flatpickr("#date-bus", { altInput: true, altFormat: "F j, Y", dateFormat: "Y-m-d", minDate: "today" });
    flatpickr("#date-train", { altInput: true, altFormat: "F j, Y", dateFormat: "Y-m-d", minDate: "today" });
    flatpickr("#date-flight", { altInput: true, altFormat: "F j, Y", dateFormat: "Y-m-d", minDate: "today" });
    flatpickr("#return-date-flight", { altInput: true, altFormat: "F j, Y", dateFormat: "Y-m-d", minDate: "today" });
    flatpickr("#check-in", { altInput: true, altFormat: "F j, Y", dateFormat: "Y-m-d", minDate: "today" });
    flatpickr("#check-out", { altInput: true, altFormat: "F j, Y", dateFormat: "Y-m-d", minDate: "today" });

    // --- Mobile Menu Toggle ---
    const mobileMenuButton = document.getElementById('mobile-menu-button');
    const mobileMenu = document.getElementById('mobile-menu');
    mobileMenuButton.addEventListener('click', () => mobileMenu.classList.toggle('hidden'));

    // --- Search Form Logic ---
    const searchTabs = document.querySelectorAll('.search-tab');
    const searchForms = document.querySelectorAll('.search-form');
    const searchContentWrapper = document.getElementById('search-content-wrapper');

    const handleContentChange = (changeFunction) => {
        searchContentWrapper.classList.add('fading');
        setTimeout(() => {
            changeFunction();
            searchContentWrapper.classList.remove('fading');
        }, 150);
    };

    searchTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            handleContentChange(() => {
                document.querySelector('.search-tab.active-tab')?.classList.remove('active-tab');
                tab.classList.add('active-tab');
                const searchType = tab.dataset.type;
                searchForms.forEach(form => {
                    form.classList.toggle('hidden', form.id !== `${searchType}-search-form`);
                });
            });
        });
    });

    searchForms.forEach(form => {
        form.querySelectorAll('input[name="trip-type"]').forEach(radio => {
            radio.addEventListener('change', (e) => {
                form.querySelector('.return-date-wrapper').classList.toggle('expanded', e.target.value === 'round-trip');
            });
        });
    });
    flatpickr(".return-date", { altInput: true, altFormat: "F j, Y", dateFormat: "Y-m-d", minDate: "today" });

    // --- START: My Account Logic ---
    const myAccountModal = document.getElementById('my-account-modal');
    const updateProfileForm = document.getElementById('update-profile-form');
    const changePasswordForm = document.getElementById('change-password-form');

    const handleMyAccountClick = async () => {
        const token = localStorage.getItem('authToken');
        if (!token) return;

        openModal(myAccountModal);

        try {
            const response = await fetch(`${API_BASE_URL}/user`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const user = await response.json();
            if (!response.ok) throw new Error(user.error || 'Could not fetch user data');

            // Populate the form with current user data
            document.getElementById('account-name').value = user.name;
            document.getElementById('account-email').value = user.email;
        } catch (error) {
            showToast(error.message);
            closeModal(); // Close modal if we can't get user data
        }
    };

    updateProfileForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const token = localStorage.getItem('authToken');
        const name = document.getElementById('account-name').value;
        const email = document.getElementById('account-email').value;

        try {
            const response = await fetch(`${API_BASE_URL}/user/profile`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ name, email })
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || 'Failed to update profile.');

            // IMPORTANT: Update the token in localStorage with the new one from the server
            localStorage.setItem('authToken', result.token);
            checkLoginStatus(); // Re-run to update the "Welcome" message
            showToast('Profile updated successfully!', 'success');
        } catch (error) {
            showToast(`Error: ${error.message}`);
        }
    });

    changePasswordForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const token = localStorage.getItem('authToken');
        const currentPassword = document.getElementById('current-password').value;
        const newPassword = document.getElementById('new-password').value;
        const confirmNewPassword = document.getElementById('confirm-new-password').value;

        if (newPassword !== confirmNewPassword) {
            showToast('New passwords do not match.');
            return;
        }

        const passwordRegex = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
        if (!passwordRegex.test(newPassword)) {
            showToast('New password must be at least 8 characters long and contain a letter, a number, and a symbol.');
            return;
        }

        try {
            const response = await fetch(`${API_BASE_URL}/user/password`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ currentPassword, newPassword })
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || 'Failed to change password.');

            showToast('Password changed successfully!', 'success');
            changePasswordForm.reset();
        } catch (error) {
            showToast(`Error: ${error.message}`);
        }
    });

    document.getElementById('my-account-btn').addEventListener('click', handleMyAccountClick);
    document.getElementById('my-account-btn-mobile').addEventListener('click', handleMyAccountClick);
    // --- END: My Account Logic ---

    // --- Autocomplete Logic ---
    document.querySelectorAll('.autocomplete-input').forEach(input => {
        const resultsContainer = input.nextElementSibling;
        input.addEventListener('input', () => {
            const query = input.value.toLowerCase();
            resultsContainer.innerHTML = '';
            if (query.length < 1) return resultsContainer.classList.add('hidden');
            const filtered = indianLocations.filter(loc => loc.toLowerCase().includes(query));
            if (filtered.length) {
                resultsContainer.classList.remove('hidden');
                filtered.forEach(loc => {
                    const item = document.createElement('div');
                    item.className = 'autocomplete-item';
                    item.textContent = loc;
                    item.addEventListener('click', () => {
                        input.value = loc;
                        resultsContainer.classList.add('hidden');
                    });
                    resultsContainer.appendChild(item);
                });
            } else {
                resultsContainer.classList.add('hidden');
            }
        });
    });
    document.addEventListener('click', (e) => {
        if (!e.target.classList.contains('autocomplete-input')) {
            document.querySelectorAll('.autocomplete-results').forEach(res => res.classList.add('hidden'));
        }
    });

    // --- REPLACE the existing handleSearch function with this one ---
    const handleSearch = async (e) => {
        e.preventDefault();
        const token = localStorage.getItem('authToken');
        if (!token) {
            showToast('Please sign in to search and book.');
            openModal(document.getElementById('auth-modal'), document.getElementById('signin-form-container'));
            return;
        }

        const formId = e.target.id;
        const searchType = formId.split('-')[0];

        const searchParams = { searchType };

        // Get data from the correct form
        switch (searchType) {
            case 'bus':
                searchParams.from = document.getElementById('from-bus').value.split(' - ')[0] || 'Chennai';
                searchParams.to = document.getElementById('to-bus').value.split(' - ')[0] || 'Hyderabad';
                searchParams.date = document.getElementById('date-bus')._flatpickr.input.value;
                break;
            case 'train':
                searchParams.from = document.getElementById('from-train').value.split(' - ')[0] || 'Chennai';
                searchParams.to = document.getElementById('to-train').value.split(' - ')[0] || 'Hyderabad';
                searchParams.date = document.getElementById('date-train')._flatpickr.input.value;
                break;
            case 'flight':
                searchParams.from = document.getElementById('from-flight').value.split(' - ')[0] || 'Chennai';
                searchParams.to = document.getElementById('to-flight').value.split(' - ')[0] || 'Hyderabad';
                searchParams.date = document.getElementById('date-flight')._flatpickr.input.value;
                break;
            case 'hotel':
                searchParams.from = document.getElementById('location-hotel').value.split(' - ')[0] || 'Chennai';
                searchParams.to = 'N/A'; // Hotels don't have a 'to'
                searchParams.date = document.getElementById('check-in')._flatpickr.input.value;
                break;
        }

        if (!searchParams.date) {
            showToast('Please select a date for your search.');
            return;
        }

        // Store params for later use (like refreshing)
        sessionStorage.setItem('lastSearch', JSON.stringify(searchParams));

        try {
            // 1. Call the backend to start scraping
            const scrapeResponse = await fetch(`${API_BASE_URL}/search-and-scrape`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(searchParams)
            });
            if (!scrapeResponse.ok) throw new Error('Failed to start search process.');

            showToast('Searching for the best deals... Results will appear shortly.', 'success');

            // 2. Show the results section and start polling for results
            showAvailableBookings();

        } catch (error) {
            showToast(`Error: ${error.message}`);
        }
    };

    document.querySelectorAll('.search-form').forEach(form => form.addEventListener('submit', handleSearch));

    // --- ADD THESE NEW FUNCTIONS (e.g., after handleSearch) ---

    const availableBookingsSection = document.getElementById('available-bookings-section');
    const resultsContainer = document.getElementById('booking-results-container');
    const noResultsMsg = document.getElementById('no-booking-results');
    const resultsTypeSpan = document.getElementById('booking-results-type');

    // Fetches results from the JSON and renders them
    const fetchAndRenderResults = async () => {
        const lastSearch = JSON.parse(sessionStorage.getItem('lastSearch'));
        if (!lastSearch) return;

        const token = localStorage.getItem('authToken');
        resultsContainer.innerHTML = `<div class="text-center text-gray-500 md:col-span-3"><svg class="animate-spin h-8 w-8 text-orange-500 mx-auto" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg><p class="mt-2 text-gray-600">Loading results...</p></div>`;
        noResultsMsg.classList.add('hidden');

        try {
            const response = await fetch(`${API_BASE_URL}/results/${lastSearch.searchType}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const results = await response.json();

            if (results.length === 0) {
                resultsContainer.innerHTML = '';
                noResultsMsg.classList.remove('hidden');
                return;
            }

            resultsContainer.innerHTML = results.map(item => `
    <div class="bg-white rounded-xl shadow-md overflow-hidden p-6 flex flex-col">
        <div class="flex-grow">
            <div class="flex justify-between items-start">
                <h4 class="text-lg font-bold text-gray-800">${item.name}</h4>
                <span class="text-sm font-bold bg-green-100 text-green-800 px-2 py-1 rounded-full">${item.rating} ★</span>
            </div>
            <div class="flex justify-between items-center mt-4">
                <div>
                    <p class="text-xs text-gray-500">Departure</p>
                    <p class="font-bold text-lg">${item.departure || 'N/A'}</p>
                </div>
                <div class="text-gray-400">&rarr;</div>
                <div>
                    <p class="text-xs text-gray-500">Arrival</p>
                    <p class="font-bold text-lg">${item.arrival || 'N/A'}</p>
                </div>
            </div>
            <p class="text-2xl font-extrabold theme-text-orange mt-4 text-center">${item.price}</p>
        </div>
        <button class="book-now-btn mt-6 w-full theme-orange-light text-orange-800 font-bold p-3 rounded-lg hover:bg-orange-200 transition" data-item='${JSON.stringify(item)}'>Book Now</button>
    </div>
        `).join('');

            // Add event listeners to the new buttons
            document.querySelectorAll('.book-now-btn').forEach(btn => {
                btn.addEventListener('click', handleBookNowClick);
            });

        } catch (error) {
            showToast(`Could not load results: ${error.message}`);
            resultsContainer.innerHTML = '';
            noResultsMsg.classList.remove('hidden');
        }
    };

    // Shows the booking section and triggers the first fetch
    const showAvailableBookings = () => {
        const lastSearch = JSON.parse(sessionStorage.getItem('lastSearch'));
        if (!lastSearch) return;

        resultsTypeSpan.textContent = lastSearch.searchType;
        availableBookingsSection.classList.remove('hidden');
        availableBookingsSection.scrollIntoView({ behavior: 'smooth' });

        // Fetch results immediately, and then poll a few times in case the file isn't ready
        setTimeout(fetchAndRenderResults, 2000); // Wait 2s for scraper to run first time
    };

    // Handles clicking "Book Now" on a result card
    const handleBookNowClick = (e) => {
        const itemData = JSON.parse(e.currentTarget.dataset.item);
        const lastSearch = JSON.parse(sessionStorage.getItem('lastSearch'));

        const bookingInfo = {
            item: itemData,
            ...lastSearch
        };

        sessionStorage.setItem('currentBooking', JSON.stringify(bookingInfo));
        window.location.href = 'booking.html';
    };

    document.getElementById('refresh-bookings-btn').addEventListener('click', fetchAndRenderResults);

    // --- My Booking History Logic ---
    const bookingHistoryModal = document.getElementById('booking-history-modal');
    const upcomingContainer = document.getElementById('upcoming-bookings-container');
    const finishedContainer = document.getElementById('finished-bookings-container');

    const handleMyBookingsClick = async () => {
        const token = localStorage.getItem('authToken');
        if (!token) return;

        openModal(bookingHistoryModal);
        upcomingContainer.innerHTML = '<p>Loading your bookings...</p>';
        finishedContainer.innerHTML = '';

        try {
            const response = await fetch(`${API_BASE_URL}/bookings`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const bookings = await response.json();
            if (!response.ok) throw new Error(bookings.error || 'Could not fetch bookings');

            const upcoming = bookings.filter(b => b.status === 'upcoming');
            const finished = bookings.filter(b => b.status !== 'upcoming');

            renderBookings(upcoming, upcomingContainer);
            renderBookings(finished, finishedContainer);

        } catch (error) {
            upcomingContainer.innerHTML = `<p class="text-red-500">${error.message}</p>`;
        }
    };

    const renderBookings = (bookings, container) => {
        if (bookings.length === 0) {
            container.innerHTML = `<p class="text-sm text-gray-500">No bookings in this category.</p>`;
            return;
        }
        container.innerHTML = bookings.map(b => `
      <div class="border rounded-lg p-4" data-booking-id="${b.id}">
        <div class="flex flex-col sm:flex-row justify-between sm:items-start">
            <div>
                <span class="text-xs font-semibold uppercase px-2 py-1 rounded-full ${b.status === 'upcoming' ? 'bg-blue-100 text-blue-800' : (b.status === 'cancelled' ? 'bg-red-100 text-red-800' : 'bg-gray-100 text-gray-800')}">${b.status}</span>
                <h3 class="text-lg font-bold mt-2">${b.travel_details.name}</h3>
                <p class="text-sm text-gray-500">Travel Date: ${new Date(b.travel_date).toDateString()}</p>
            </div>
            <div class="text-left sm:text-right mt-4 sm:mt-0">
                <p class="text-xl font-bold">${b.travel_details.price}</p>
                <div class="flex space-x-2 mt-2">
                    <button class="view-details-btn text-sm text-orange-600 hover:underline" data-booking-id="${b.id}">View Details</button>
                    ${b.status === 'upcoming' ? `<button class="cancel-booking-btn text-sm text-red-600 hover:underline" data-booking-id="${b.id}">Cancel</button>` : ''}
                </div>
            </div>
        </div>
      </div>
    `).join('');

        container.querySelectorAll('.cancel-booking-btn').forEach(btn => btn.addEventListener('click', handleCancelBooking));
        container.querySelectorAll('.view-details-btn').forEach(btn => btn.addEventListener('click', handleViewDetailsClick));
    };

    const handleCancelBooking = async (e) => {
        const bookingId = e.target.dataset.bookingId;
        if (!confirm('Are you sure you want to cancel this booking? This cannot be undone.')) return;

        const token = localStorage.getItem('authToken');
        try {
            const response = await fetch(`${API_BASE_URL}/bookings/${bookingId}/cancel`, {
                method: 'PUT',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error);

            showToast(result.message, 'success');
            handleMyBookingsClick(); // Refresh the list
        } catch (error) {
            showToast(`Error: ${error.message}`);
        }
    };

    // --- END OF NEW FUNCTIONS ---

    const bookingDetailsModal = document.getElementById('booking-details-modal');
    const bookingDetailsContainer = document.getElementById('booking-details-container');
    const backToHistoryBtn = document.getElementById('back-to-history-btn');

    backToHistoryBtn.addEventListener('click', () => {
        closeModal();
        openModal(bookingHistoryModal);
    });

    const handleViewDetailsClick = async (e) => {
        const bookingId = e.currentTarget.dataset.bookingId;
        const token = localStorage.getItem('authToken');

        bookingDetailsContainer.innerHTML = '<p>Loading details...</p>';
        openModal(bookingDetailsModal);

        // A little trick to close one modal and open another smoothly
        setTimeout(async () => {
            try {
                // We need to fetch the full booking again to get passenger details
                // For this example, we'll just use the data we already have.
                // In a real app, you would fetch `/api/bookings/${bookingId}`
                const response = await fetch(`${API_BASE_URL}/bookings`, { headers: { 'Authorization': `Bearer ${token}` } });
                const bookings = await response.json();
                const booking = bookings.find(b => b.id == bookingId);

                if (!booking) throw new Error('Booking not found.');

                const passengerList = booking.passenger_details.map(p => `
                <li class="flex justify-between py-2 border-b">
                    <span>${p.name}</span>
                    <span class="text-gray-500">${p.gender}, ${p.age} years</span>
                </li>
            `).join('');

                bookingDetailsContainer.innerHTML = `
                <div class="space-y-4">
                    <div>
                        <h3 class="text-lg font-bold">${booking.travel_details.name}</h3>
                        <p class="text-sm text-gray-500">${new Date(booking.travel_date).toDateString()}</p>
                    </div>
                    <div class="border-t pt-4">
                        <h4 class="font-semibold mb-2">Passengers</h4>
                        <ul class="space-y-1">${passengerList}</ul>
                    </div>
                    <div class="border-t pt-4 text-right">
                        <p class="text-gray-500">Total Price</p>
                        <p class="text-2xl font-bold">${booking.travel_details.price}</p>
                    </div>
                </div>
            `;

            } catch (error) {
                bookingDetailsContainer.innerHTML = `<p class="text-red-500">${error.message}</p>`;
            }
        }, 250); // Delay allows the modal animations to look smooth
    };

    // --- END OF NEW FUNCTIONS ---

    // --- Trip Planner ---
    const plannerForm = document.getElementById('planner-form');
    const planOutput = document.getElementById('plan-output');
    const saveTripContainer = document.getElementById('save-trip-container');

    // This variable will hold the raw markdown from the AI
    let rawMarkdownPlan = null;

    plannerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const destination = document.getElementById('destination').value.trim();
        const days = document.getElementById('days').value.trim();
        const members = document.getElementById('members').value.trim();
        const interests = document.getElementById('interests').value.trim();
        const description = document.getElementById('description').value.trim();

        if (!destination || !days || !members) {
            planOutput.innerHTML = '<p class="text-red-500 p-4">Please fill out Destination, Days, and Members fields.</p>';
            return;
        }

        planOutput.scrollIntoView({ behavior: 'smooth' });
        planOutput.innerHTML = `<div class="text-center text-gray-500 flex flex-col justify-center h-full"><svg class="animate-spin h-8 w-8 text-orange-500 mx-auto" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg><p class="mt-2 text-gray-600">Generating your adventure...</p></div>`;

        let userPrompt = `Create a detailed travel itinerary for ${members} people for a ${days}-day trip to ${destination.split(' - ')[0]}, focusing on their interest in ${interests || 'general sightseeing'}.`;
        if (description) userPrompt += ` Also, consider these details: "${description}".`;
        userPrompt += ` Provide a day-by-day plan with activities, local food recommendations, and a rough daily budget estimate. Format the output cleanly using Markdown.`;

        try {
            const response = await fetch(GEMINI_API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ contents: [{ parts: [{ text: userPrompt }] }] })
            });

            if (!response.ok) throw new Error(`API error: ${response.statusText}`);

            const result = await response.json();
            const markdownText = result.candidates[0].content.parts[0].text;

            // Store the raw markdown to be used when saving
            rawMarkdownPlan = markdownText;

            const htmlContent = marked.parse(markdownText);
            planOutput.innerHTML = `<div class="p-4">${htmlContent}</div>`;

            if (localStorage.getItem('authToken')) {
                saveTripContainer.classList.remove('hidden');
            }

        } catch (error) {
            console.error('Error with Gemini API:', error);
            planOutput.innerHTML = '<p class="text-red-700 p-4">Sorry, we couldn\'t generate a plan right now. Please try again later.</p>';
        }
    });

    // --- Save Trip Logic ---
    const saveTripBtn = document.getElementById('save-trip-btn');
    saveTripBtn.addEventListener('click', async () => {
        const token = localStorage.getItem('authToken');
        const destination = document.getElementById('destination').value.trim();
        const days = document.getElementById('days').value.trim();
        const members = document.getElementById('members').value.trim();

        if (!token || !rawMarkdownPlan) {
            showToast('Please generate a plan and be logged in to save.');
            return;
        }

        // Prepare the data to save, sending the raw markdown
        const tripToSave = {
            destination,
            days,
            members,
            itinerary_md: rawMarkdownPlan
        };

        try {
            const response = await fetch(`${API_BASE_URL}/trips`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(tripToSave)
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || 'Failed to save trip.');
            showToast('Trip saved successfully!', 'success');
            saveTripContainer.classList.add('hidden');
        } catch (error) {
            showToast(`Error: ${error.message}`);
        }
    });

    // --- My Trips button logic ---
    const myTripsModal = document.getElementById('my-trips-modal');
    const myOwnedTripsContainer = document.getElementById('my-owned-trips-container');
    const myCollaboratedTripsContainer = document.getElementById('my-collaborated-trips-container');

    const handleMyTripsClick = async () => {
        const token = localStorage.getItem('authToken');
        if (!token) return;

        myOwnedTripsContainer.innerHTML = '<p>Loading your trips...</p>';
        myCollaboratedTripsContainer.innerHTML = '<p>Loading shared trips...</p>';
        openModal(myTripsModal);

        try {
            const response = await fetch(`${API_BASE_URL}/trips`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const trips = await response.json();
            if (!response.ok) throw new Error(trips.error || 'Could not fetch trips');

            const currentUser = parseJwt(token);
            const ownedTrips = trips.filter(trip => trip.user_id === currentUser.userId);
            const collaboratedTrips = trips.filter(trip => trip.user_id !== currentUser.userId);

            renderTrips(ownedTrips, myOwnedTripsContainer, true);
            renderTrips(collaboratedTrips, myCollaboratedTripsContainer, false);

        } catch (error) {
            myOwnedTripsContainer.innerHTML = `<p class="text-red-500">${error.message}</p>`;
            myCollaboratedTripsContainer.innerHTML = '';
        }
    };

    const renderTrips = (trips, container, isOwner) => {
        if (trips.length === 0) {
            container.innerHTML = `<p class="text-sm text-gray-500">No trips in this category.</p>`;
            return;
        }

        container.innerHTML = trips.map(trip => `
        <div class="border rounded-lg p-4" data-trip-id="${trip.id}">
            <div class="flex justify-between items-start">
                <div>
                    <h3 class="text-xl font-bold">${trip.destination}</h3>
                    <p class="text-sm text-gray-500">Created by: ${trip.owner_name}</p>
                    <p class="text-xs text-gray-400 mt-1">${new Date(trip.created_at).toLocaleString()}</p>
                </div>
                <div class="flex items-center space-x-1">
                    <button class="edit-trip-btn p-2 rounded-full hover:bg-gray-100 transition" data-trip-id="${trip.id}" title="Edit">
                        <svg class="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path></svg>
                    </button>
                    ${isOwner ? `
                    <button class="share-trip-btn p-2 rounded-full hover:bg-gray-100 transition" data-trip-id="${trip.id}" title="Share">
                        <svg class="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12s-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.368a3 3 0 105.367 2.684 3 3 0 00-5.367-2.684z"></path></svg>
                    </button>` : ''}
                    <button class="delete-trip-btn p-2 rounded-full hover:bg-red-50 transition" data-trip-id="${trip.id}" title="${isOwner ? 'Delete Trip' : 'Leave Trip'}">
                        <svg class="w-5 h-5 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                    </button>
                </div>
            </div>
            <details>
                <summary class="cursor-pointer theme-text-orange mt-2">View Itinerary</summary>
                <div class="prose max-w-none mt-2 itinerary-content">${trip.itinerary_html}</div>
            </details>
        </div>
    `).join('');

        container.querySelectorAll('.edit-trip-btn').forEach(btn => btn.addEventListener('click', (e) => handleEditTripClick(e.currentTarget.dataset.tripId)));
        container.querySelectorAll('.share-trip-btn').forEach(btn => btn.addEventListener('click', (e) => handleShareTripClick(e.currentTarget.dataset.tripId)));
        container.querySelectorAll('.delete-trip-btn').forEach(btn => btn.addEventListener('click', (e) => handleDeleteTripClick(e.currentTarget.dataset.tripId, isOwner)));
    };

    const handleEditTripClick = async (tripId) => {
        const token = localStorage.getItem('authToken');
        try {
            const response = await fetch(`${API_BASE_URL}/trips/${tripId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const trip = await response.json();
            if (!response.ok) throw new Error(trip.error || 'Could not fetch trip details.');

            document.getElementById('edit-trip-id').value = trip.id;
            document.getElementById('edit-destination').value = trip.destination;
            document.getElementById('edit-days').value = trip.days;
            document.getElementById('edit-members').value = trip.members;

            // Use markdown for editing, with a fallback for old data.
            // For old trips, this will be a one-time, lossy conversion. New trips will edit perfectly.
            document.getElementById('edit-itinerary').value = trip.itinerary_md || trip.itinerary_html.replace(/<br>/g, '\n').replace(/<[^>]+>/g, '');

            openModal(document.getElementById('edit-trip-modal'));

        } catch (error) {
            showToast(`Error fetching trip details: ${error.message}`);
        }
    };

    document.getElementById('edit-trip-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const tripId = document.getElementById('edit-trip-id').value;
        const token = localStorage.getItem('authToken');

        // This object now correctly sends the raw markdown text
        const updatedTrip = {
            destination: document.getElementById('edit-destination').value,
            days: document.getElementById('edit-days').value,
            members: document.getElementById('edit-members').value,
            itinerary_md: document.getElementById('edit-itinerary').value // Send markdown
        };

        console.log('Sending this data to the server:', updatedTrip);

        try {
            const response = await fetch(`${API_BASE_URL}/trips/${tripId}`, {
                method: 'PUT', // This should be PUT to update data
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(updatedTrip)
            });

            const result = await response.json();
            if (!response.ok) throw new Error(result.error);

            showToast('Trip updated successfully!', 'success');
            closeModal();
            handleMyTripsClick(); // Refresh the trips list
        } catch (error) {
            showToast(`Error updating trip: ${error.message}`);
        }
    });

    const handleDeleteTripClick = async (tripId, isOwner) => {
        const message = isOwner
            ? 'Are you sure you want to permanently delete this trip? This action cannot be undone.'
            : 'Are you sure you want to leave this trip? You will lose access unless you are invited again.';

        if (!confirm(message)) return;

        const token = localStorage.getItem('authToken');
        try {
            const response = await fetch(`${API_BASE_URL}/trips/${tripId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error);
            showToast(result.message, 'success');
            document.querySelector(`div[data-trip-id="${tripId}"]`).remove();
        } catch (error) {
            showToast(`Error: ${error.message}`);
        }
    };

    const handleShareTripClick = (tripId) => {
        const shareTripModal = document.getElementById('share-trip-modal');
        document.getElementById('share-trip-id').value = tripId;
        openModal(shareTripModal);
    };

    const shareTripForm = document.getElementById('share-trip-form');
    shareTripForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const tripId = document.getElementById('share-trip-id').value;
        const email = document.getElementById('share-email').value;
        const token = localStorage.getItem('authToken');

        try {
            const response = await fetch(`${API_BASE_URL}/trips/${tripId}/collaborators`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ email })
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error);
            showToast('Trip shared successfully!', 'success');
            closeModal();
        } catch (error) {
            showToast(`Error: ${error.message}`);
        }
    });
    document.getElementById('my-trips-btn').addEventListener('click', handleMyTripsClick);
    document.getElementById('my-trips-btn-mobile').addEventListener('click', handleMyTripsClick);
    document.getElementById('my-bookings-btn').addEventListener('click', handleMyBookingsClick);

    // --- Auth Modal & UI Logic ---
    const authModal = document.getElementById('auth-modal');
    const forgotPasswordModal = document.getElementById('forgot-password-modal');
    const resetPasswordModal = document.getElementById('reset-password-modal');
    const allModals = document.querySelectorAll('.modal');

    const signinFormContainer = document.getElementById('signin-form-container');
    const signupFormContainer = document.getElementById('signup-form-container');

    const openModal = (modal, containerToShow) => {
        allModals.forEach(m => m.classList.add('hidden'));
        if (containerToShow) {
            modal.querySelectorAll('div[id$="-form-container"]').forEach(c => c.classList.add('hidden'));
            containerToShow.classList.remove('hidden');
        }

        // --- KEY CHANGE: RESET THE MODAL'S ANIMATION STATE ---
        // This ensures the modal is ready to be animated IN, even if it was just hidden.
        modal.classList.add('opacity-0');
        modal.querySelector('.modal-content').classList.add('scale-95');
        // --- END OF KEY CHANGE ---

        modal.classList.remove('hidden');

        setTimeout(() => {
            modal.classList.remove('opacity-0');
            modal.querySelector('.modal-content').classList.remove('scale-95');
        }, 10);
        document.body.classList.add('overflow-hidden');
    };

    const closeModal = () => {
        allModals.forEach(modal => {
            modal.classList.add('opacity-0');
            modal.querySelector('.modal-content').classList.add('scale-95');
            setTimeout(() => modal.classList.add('hidden'), 250);
        });
        document.body.classList.remove('overflow-hidden');
    };

    document.getElementById('signin-btn').addEventListener('click', () => openModal(authModal, signinFormContainer));
    document.getElementById('signup-btn').addEventListener('click', () => openModal(authModal, signupFormContainer));
    document.getElementById('signin-btn-mobile').addEventListener('click', () => openModal(authModal, signinFormContainer));
    document.getElementById('signup-btn-mobile').addEventListener('click', () => openModal(authModal, signupFormContainer));

    allModals.forEach(modal => {
        const closeButton = modal.querySelector('.modal-close');
        if (closeButton) closeButton.addEventListener('click', closeModal);
        modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
    });

    // --- START: NEW PASSWORD TOGGLE LOGIC ---
    const handlePasswordToggle = (e) => {
        const button = e.currentTarget;
        const input = button.previousElementSibling;
        const eyeOpen = button.querySelector('.eye-open');
        const eyeClosed = button.querySelector('.eye-closed');

        if (input.type === 'password') {
            input.type = 'text';
            eyeOpen.classList.add('hidden');
            eyeClosed.classList.remove('hidden');
        } else {
            input.type = 'password';
            eyeOpen.classList.remove('hidden');
            eyeClosed.classList.add('hidden');
        }
    };

    document.querySelectorAll('.password-toggle').forEach(button => {
        button.addEventListener('click', handlePasswordToggle);
    });
    // --- END: NEW PASSWORD TOGGLE LOGIC ---

    // --- Back button logic for modals ---
    const backToMyTrips = (e) => {
        e.preventDefault();
        openModal(myTripsModal);
    };

    document.getElementById('back-to-my-trips-from-edit').addEventListener('click', backToMyTrips);
    document.getElementById('back-to-my-trips-from-share').addEventListener('click', backToMyTrips);


    const dropdownLoggedOut = document.getElementById('dropdown-logged-out');
    const dropdownLoggedIn = document.getElementById('dropdown-logged-in');
    const usernameDisplay = document.getElementById('username-display');
    const loggedOutNavMobile = document.getElementById('logged-out-nav-mobile');
    const loggedInNavMobile = document.getElementById('logged-in-nav-mobile');
    const usernameDisplayMobile = document.getElementById('username-display-mobile');
    const userMenuButton = document.getElementById('user-menu-button');
    const userMenuDropdown = document.getElementById('user-menu-dropdown');

    userMenuButton.addEventListener('click', () => userMenuDropdown.classList.toggle('hidden'));
    document.addEventListener('click', (e) => {
        if (!userMenuButton.contains(e.target) && !userMenuDropdown.contains(e.target)) {
            userMenuDropdown.classList.add('hidden');
        }
    });

    function parseJwt(token) {
        try { return JSON.parse(atob(token.split('.')[1])); } catch (e) { return null; }
    }

    function showLoggedInUI(user) {
        dropdownLoggedOut.classList.add('hidden');
        dropdownLoggedIn.classList.remove('hidden');
        usernameDisplay.textContent = `Welcome, ${user.name}`;
        loggedOutNavMobile.classList.add('hidden');
        loggedInNavMobile.classList.remove('hidden');
        usernameDisplayMobile.textContent = `Welcome, ${user.name}`;
        if (currentGeneratedPlan) saveTripContainer.classList.remove('hidden');
    }

    function showLoggedOutUI() {
        dropdownLoggedIn.classList.add('hidden');
        dropdownLoggedOut.classList.remove('hidden');
        loggedInNavMobile.classList.add('hidden');
        loggedOutNavMobile.classList.remove('hidden');
        saveTripContainer.classList.add('hidden');
        userMenuDropdown.classList.add('hidden');
    }

    function handleLogout() {
        localStorage.removeItem('authToken');
        showLoggedOutUI();
        showToast('You have been signed out.', 'success');
    }
    document.getElementById('logout-btn').addEventListener('click', handleLogout);
    document.getElementById('logout-btn-mobile').addEventListener('click', handleLogout);

    const checkLoginStatus = () => {
        const token = localStorage.getItem('authToken');
        const user = token ? parseJwt(token) : null;
        if (user) {
            showLoggedInUI(user);
        } else {
            showLoggedOutUI();
        }
    };

    const signinForm = document.getElementById('signin-form');
    const rememberMeCheckbox = document.getElementById('remember-me');

    // On page load, check for saved email
    if (localStorage.getItem('rememberedEmail')) {
        document.getElementById('signin-email').value = localStorage.getItem('rememberedEmail');
        rememberMeCheckbox.checked = true;
    }

    signinForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('signin-email').value;
        const password = document.getElementById('signin-password').value;
        const rememberMe = rememberMeCheckbox.checked;

        try {
            const response = await fetch(`${API_BASE_URL}/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password, rememberMe })
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error);
            localStorage.setItem('authToken', result.token);

            if (rememberMe) {
                localStorage.setItem('rememberedEmail', email);
            } else {
                localStorage.removeItem('rememberedEmail');
            }

            showLoggedInUI(parseJwt(result.token));
            showToast('Signed in successfully!', 'success');
            closeModal();
        } catch (error) {
            showToast(`Error: ${error.message}`);
        }
    });

    const signupForm = document.getElementById('signup-form');
    signupForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('signup-name').value;
        const email = document.getElementById('signup-email').value;
        const password = document.getElementById('signup-password').value;
        const confirmPassword = document.getElementById('signup-password-confirm').value;

        if (password !== confirmPassword) {
            showToast('Passwords do not match.');
            return;
        }
        const passwordRegex = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
        if (!passwordRegex.test(password)) {
            showToast('Password must be at least 8 characters long and contain a letter, a number, and a symbol.');
            return;
        }

        try {
            const response = await fetch(`${API_BASE_URL}/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, email, password })
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error);
            showToast(result.message, 'success');
            signupForm.reset();
            openModal(authModal, signinFormContainer);
        } catch (error) {
            showToast(`Error: ${error.message}`);
        }
    });

    // --- ADD THIS Toast FUNCTION ---
    const showToast = (message, type = 'error') => {
        const container = document.getElementById('toast-container');
        if (!container) return;

        const toast = document.createElement('div');
        let iconSvg = '';

        // Choose icon and class based on the type
        if (type === 'success') {
            toast.className = 'toast toast-success';
            iconSvg = `
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path>
            </svg>
        `;
        } else { // Default to error
            toast.className = 'toast toast-error';
            iconSvg = `
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
            </svg>
        `;
        }

        toast.innerHTML = `
        <div class="icon">${iconSvg}</div>
        <div class="message">${message}</div>
    `;

        container.appendChild(toast);

        // Auto-remove the toast after 5 seconds
        setTimeout(() => {
            toast.classList.add('fade-out');
            toast.addEventListener('animationend', () => {
                toast.remove();
            });
        }, 4000);
    };
    // --- END OF Toast FUNCTION ---

    // --- Password Reset Logic ---
    const forgotPasswordLink = document.getElementById('forgot-password-link');
    const forgotPasswordForm = document.getElementById('forgot-password-form');
    const resetPasswordForm = document.getElementById('reset-password-form');

    forgotPasswordLink.addEventListener('click', (e) => {
        e.preventDefault();
        openModal(forgotPasswordModal);
    });

    forgotPasswordForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('forgot-email').value;
        try {
            const response = await fetch(`${API_BASE_URL}/forgot-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email })
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error);
            showToast(result.message, 'success');
            closeModal();
        } catch (error) {
            showToast(`Error: ${error.message}`);
        }
    });

    resetPasswordForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const password = document.getElementById('reset-password').value;
        const confirmPassword = document.getElementById('reset-password-confirm').value;
        const token = document.getElementById('reset-token-input').value;

        if (password !== confirmPassword) {
            showToast('Passwords do not match.');
            return;
        }

        try {
            const response = await fetch(`${API_BASE_URL}/reset-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token, password })
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error);
            showToast(result.message, 'success');
            closeModal();
        } catch (error) {
            showToast(`Error: ${error.message}`);
        }
    });

    const checkForResetToken = () => {
        const urlParams = new URLSearchParams(window.location.search);
        const token = urlParams.get('token');
        if (token) {
            document.getElementById('reset-token-input').value = token;
            openModal(resetPasswordModal);
            window.history.replaceState({}, document.title, window.location.pathname);
        }
    };

    // --- Scroll Animations ---
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) entry.target.classList.add('is-visible');
        });
    }, { threshold: 0.1 });
    document.querySelectorAll('.fade-in-section').forEach(section => observer.observe(section));

    // --- INITIALIZATION ---
    checkLoginStatus();
    checkForResetToken(); // Assuming this is here from a previous step

    // --- ADD THIS BLOCK ---
    if (sessionStorage.getItem('bookingStatus') === 'success') {
        showToast('Your booking was successful!', 'success');
        sessionStorage.removeItem('bookingStatus'); // Clear the flag
    }
    // --- END OF ADDED BLOCK ---

    if (sessionStorage.getItem('bookingStatus') === 'timeout') {
        showToast('Payment timed out. Please try again.');
        sessionStorage.removeItem('bookingStatus');
    }

    window.addEventListener('load', () => {
        checkForResetToken();
        handleUrlHash();
    });
});