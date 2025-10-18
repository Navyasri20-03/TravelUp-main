document.addEventListener('DOMContentLoaded', () => {

    const API_BASE_URL = `${window.location.protocol}//${window.location.hostname}:3000/api`;

    // --- Modal Helpers ---
    const openModal = (modal) => {
        modal.classList.add('opacity-0');
        modal.querySelector('.modal-content').classList.add('scale-95');
        modal.classList.remove('hidden');
        setTimeout(() => {
            modal.classList.remove('opacity-0');
            modal.querySelector('.modal-content').classList.remove('scale-95');
        }, 10);
    };

    const closeModal = (modal) => {
        modal.classList.add('opacity-0');
        modal.querySelector('.modal-content').classList.add('scale-95');
        setTimeout(() => modal.classList.add('hidden'), 250);
    };

    // --- JWT Parser and UI State Handlers ---
    const parseJwt = (token) => {
        try { return JSON.parse(atob(token.split('.')[1])); } catch (e) { return null; }
    };

    const showLoggedInUI = (user) => {
        document.getElementById('dropdown-logged-out').classList.add('hidden');
        document.getElementById('dropdown-logged-in').classList.remove('hidden');
        document.getElementById('username-display').textContent = `Welcome, ${user.name}`;
    };

    const handleLogout = () => {
        localStorage.removeItem('authToken');
        window.location.href = 'index.html'; // Redirect to home on logout
    };
    
    // --- Page Protection and Data Loading ---
    const checkAuthStatusAndLoadData = async () => {
        const token = localStorage.getItem('authToken');
        if (!token) {
            alert("You must be logged in to view this page.");
            window.location.href = 'index.html';
            return;
        }

        const user = parseJwt(token);
        if(user) showLoggedInUI(user);

        try {
            const response = await fetch(`${API_BASE_URL}/user`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const userData = await response.json();
            if (!response.ok) throw new Error(userData.error || 'Could not fetch user data');

            document.getElementById('account-name').value = userData.name;
            document.getElementById('account-email').value = userData.email;
        } catch (error) {
            showToast(error.message);
            if(response.status === 403) {
                handleLogout();
            }
        }
    };

    // --- Form Submission Handlers ---
    const updateProfileForm = document.getElementById('update-profile-form');
    updateProfileForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const token = localStorage.getItem('authToken');
        const name = document.getElementById('account-name').value;
        const email = document.getElementById('account-email').value;

        try {
            const response = await fetch(`${API_BASE_URL}/user/profile`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ name, email })
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || 'Failed to update profile.');
            
            localStorage.setItem('authToken', result.token);
            showLoggedInUI(parseJwt(result.token));
            showToast('Profile updated successfully!', 'success');
        } catch (error) {
            showToast(`Error: ${error.message}`);
        }
    });

    const changePasswordForm = document.getElementById('change-password-form');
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

        try {
            const response = await fetch(`${API_BASE_URL}/user/password`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}`},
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

    // --- Delete Account Logic ---
    const deleteAccountBtn = document.getElementById('delete-account-btn');
    const confirmDeleteModal = document.getElementById('confirm-delete-modal');
    const cancelDeleteBtn = document.getElementById('cancel-delete-btn');
    const confirmDeleteBtn = document.getElementById('confirm-delete-btn');

    deleteAccountBtn.addEventListener('click', () => {
        openModal(confirmDeleteModal);
    });

    cancelDeleteBtn.addEventListener('click', () => {
        closeModal(confirmDeleteModal);
    });

    confirmDeleteModal.addEventListener('click', (e) => {
        if(e.target === confirmDeleteModal) closeModal(confirmDeleteModal);
    });

    const handleConfirmDelete = async () => {
        const token = localStorage.getItem('authToken');
        try {
            const response = await fetch(`${API_BASE_URL}/user`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || 'Failed to delete account.');
            
            showToast('Account deleted successfully.', 'success');
            setTimeout(() => {
                handleLogout(); 
            }, 1500);

        } catch (error) {
            showToast(`Error: ${error.message}`);
            closeModal(confirmDeleteModal);
        }
    };
    
    confirmDeleteBtn.addEventListener('click', handleConfirmDelete);

    // --- Toast Notification Function ---
    const showToast = (message, type = 'error') => {
        const container = document.getElementById('toast-container');
        if (!container) return;
        const toast = document.createElement('div');
        let iconSvg = (type === 'success')
            ? `<svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>`
            : `<svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>`;
        toast.className = `toast ${type === 'success' ? 'toast-success' : 'toast-error'}`;
        toast.innerHTML = `<div class="icon">${iconSvg}</div><div class="message">${message}</div>`;
        container.appendChild(toast);
        setTimeout(() => {
            toast.classList.add('fade-out');
            toast.addEventListener('animationend', () => toast.remove());
        }, 4000);
    };

    // --- Initialize Page ---
    document.getElementById('user-menu-button').addEventListener('click', () => document.getElementById('user-menu-dropdown').classList.toggle('hidden'));
    document.getElementById('logout-btn').addEventListener('click', handleLogout);
    
    checkAuthStatusAndLoadData();
});