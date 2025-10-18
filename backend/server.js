// In server.js
require('dotenv').config();
const express = require('express');
const axios = require('axios');
const cors = require('cors');
// --- CHANGE: Import the PostgreSQL pool
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const os = require('os');
const path = require('path');

const { spawn } = require('child_process');
const fsPromise = require('fs').promises; // Use promises for async file reading

// --- ADD THIS GLOBAL VARIABLE ---
let scrapingIntervals = {}; // To manage intervals for each search type

// --- START: ADD THIS LOGGING BLOCK ---
const fs = require('fs');
const util = require('util');
const log_file = fs.createWriteStream(path.join(__dirname, 'server.log'), { flags: 'w' });

console.log = function(d) {
    const timestamp = new Date().toISOString();
    const logLine = `[${timestamp}] [INFO] ${util.format(d)}\n`;
    log_file.write(logLine);
    process.stdout.write(logLine); // Also write to the standard terminal output
};

console.error = function(d) {
    const timestamp = new Date().toISOString();
    const logLine = `[${timestamp}] [ERROR] ${util.format(d)}\n`;
    log_file.write(logLine);
    process.stderr.write(logLine); // Also write to the standard terminal error output
};
// --- END: LOGGING BLOCK ---

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET;

// --- START: WEBSOCKET & PAYMENT LOGIC ---
const { WebSocketServer } = require('ws');
const http = require('http');

// Create an HTTP server from the Express app
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

// Store temporary payment details and WebSocket connections
const paymentSessions = new Map();

wss.on('connection', (ws, req) => {
    // Extract paymentId from the connection URL, e.g., ws://localhost:3000?pid=some_id
    const urlParams = new URLSearchParams(req.url.slice(1));
    const paymentId = urlParams.get('pid');

    if (paymentId && paymentSessions.has(paymentId)) {
        console.log(`Client connected for payment ID: ${paymentId}`);
        // Associate this WebSocket connection with the payment ID
        const session = paymentSessions.get(paymentId);
        session.ws = ws;

        ws.on('close', () => {
            console.log(`Client disconnected for payment ID: ${paymentId}`);
            if (paymentSessions.has(paymentId)) {
                paymentSessions.get(paymentId).ws = null;
            }
        });
    } else {
        console.log('Client connected without a valid payment ID.');
        ws.close();
    }
});
// --- END: WEBSOCKET & PAYMENT LOGIC ---

// ✅ 2. WRAPPED EVERYTHING IN AN ASYNC FUNCTION
async function startServer() {
    // ✅ 3. DYNAMICALLY IMPORT 'marked'
    const { marked } = await import('marked');

    // --- CHANGE: Configure the PostgreSQL connection pool
    // Make sure your .env file has the correct PGHOST, PGUSER, PGPASSWORD, PGDATABASE, PGPORT
    const db = new Pool({
        connectionString: process.env.DATABASE_URL, // Example: postgres://user:password@host:port/database
    });

    app.use(cors());
    app.use(express.json());

    app.use(express.static(path.join(__dirname, '..', 'frontend')));

    function getLocalIpAddress() {
        const networkInterfaces = os.networkInterfaces();
        for (const interfaceName in networkInterfaces) {
            const networkInterface = networkInterfaces[interfaceName];
            for (const interfaceInfo of networkInterface) {
                if (interfaceInfo.family === 'IPv4' && !interfaceInfo.internal) {
                    return interfaceInfo.address;
                }
            }
        }
        return '127.0.0.1';
    }

    function authenticateToken(req, res, next) {
        const authHeader = req.headers['authorization'];
        const token = authHeader && authHeader.split(' ')[1];
        if (token == null) return res.sendStatus(401);

        jwt.verify(token, JWT_SECRET, (err, user) => {
            if (err) return res.sendStatus(403);
            req.user = user;
            next();
        });
    }


    // --- START: USER ACCOUNT ENDPOINTS ---

    // Get current user details
    app.get('/api/user', authenticateToken, async(req, res) => {
        try {
            const { rows } = await db.query('SELECT name, email FROM users WHERE id = $1', [req.user.userId]);
            if (rows.length === 0) {
                return res.status(404).json({ error: 'User not found.' });
            }
            res.json(rows[0]);
        } catch (error) {
            console.error('Error fetching user details:', error);
            res.status(500).json({ error: 'Server error while fetching user data.' });
        }
    });

    // Update user profile (name and email)
    app.put('/api/user/profile', authenticateToken, async(req, res) => {
        const { name, email } = req.body;
        if (!name || !email) {
            return res.status(400).json({ error: 'Name and email are required.' });
        }
        try {
            await db.query('UPDATE users SET name = $1, email = $2 WHERE id = $3', [name, email, req.user.userId]);

            // Create and send a new token with the updated user info
            const updatedUser = { userId: req.user.userId, name, email };
            const token = jwt.sign(updatedUser, JWT_SECRET, { expiresIn: '1h' }); // Match your original expiration logic

            res.json({ message: 'Profile updated successfully!', token: token });
        } catch (error) {
            if (error.code === '23505') { // Handle duplicate email error
                return res.status(409).json({ error: 'This email address is already in use.' });
            }
            console.error('Error updating profile:', error);
            res.status(500).json({ error: 'Server error while updating profile.' });
        }
    });

    // Change user password
    app.put('/api/user/password', authenticateToken, async(req, res) => {
        const { currentPassword, newPassword } = req.body;
        if (!currentPassword || !newPassword) {
            return res.status(400).json({ error: 'All password fields are required.' });
        }
        try {
            const { rows } = await db.query('SELECT password FROM users WHERE id = $1', [req.user.userId]);
            const user = rows[0];

            if (!user) {
                return res.status(404).json({ error: 'User not found.' });
            }

            const isMatch = await bcrypt.compare(currentPassword, user.password);
            if (!isMatch) {
                return res.status(401).json({ error: 'Incorrect current password.' });
            }

            const hashedNewPassword = await bcrypt.hash(newPassword, 10);
            await db.query('UPDATE users SET password = $1 WHERE id = $2', [hashedNewPassword, req.user.userId]);

            res.json({ message: 'Password changed successfully!' });
        } catch (error) {
            console.error('Error changing password:', error);
            res.status(500).json({ error: 'Server error while changing password.' });
        }
    });

    // Delete a user and all their associated data
    app.delete('/api/user', authenticateToken, async(req, res) => {
        const userId = req.user.userId;
        const client = await db.connect();

        try {
            // Start a transaction
            await client.query('BEGIN');

            // 1. Get all trips owned by the user
            const ownedTripsResult = await client.query('SELECT id FROM trips WHERE user_id = $1', [userId]);
            const ownedTripIds = ownedTripsResult.rows.map(row => row.id);

            if (ownedTripIds.length > 0) {
                // 2. Delete all collaborators from the user's owned trips
                await client.query('DELETE FROM trip_collaborators WHERE trip_id = ANY($1::int[])', [ownedTripIds]);
                // NOTE: If you add more tables related to trips (like expenses, items), delete from them here.
            }

            // 3. Delete the user from any trips they were collaborating on (but didn't own)
            await client.query('DELETE FROM trip_collaborators WHERE user_id = $1', [userId]);

            // 4. Delete all trips owned by the user
            await client.query('DELETE FROM trips WHERE user_id = $1', [userId]);

            // 5. Finally, delete the user from the users table
            await client.query('DELETE FROM users WHERE id = $1', [userId]);

            // If all queries succeed, commit the transaction
            await client.query('COMMIT');

            res.status(200).json({ message: 'Account and all associated data deleted successfully.' });

        } catch (error) {
            // If any query fails, roll back the entire transaction
            await client.query('ROLLBACK');
            console.error('Error deleting account:', error);
            res.status(500).json({ error: 'Server error during account deletion.' });
        } finally {
            // Release the client back to the pool
            client.release();
        }
    });

    // --- END: USER ACCOUNT ENDPOINTS ---

    // Gemini API Proxy (No changes needed here)
    app.post('/api/gemini', async(req, res) => {
        const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
        if (!GEMINI_API_KEY) {
            return res.status(500).json({ error: 'Gemini API key not configured on the server.' });
        }
        const GEMINI_API_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`;
        try {
            const response = await axios.post(GEMINI_API_URL, req.body, {
                headers: { 'Content-Type': 'application/json' }
            });
            res.json(response.data);
        } catch (error) {
            console.error('Error calling Gemini API:', error.response ? error.response.data : error.message);
            res.status(error.response?.status || 500).json({
                error: 'Failed to fetch data from Gemini API.',
                details: error.response?.data
            });
        }
    });

    // --- START: PAYMENT ENDPOINTS ---

    app.post('/api/payment/initiate', authenticateToken, (req, res) => {
        const { bookingData } = req.body;
        if (!bookingData) {
            return res.status(400).json({ error: 'Booking data is required.' });
        }

        const paymentId = crypto.randomBytes(16).toString('hex');
        const expiration = Date.now() + 5 * 60 * 1000; // 5 minutes from now

        paymentSessions.set(paymentId, {
            bookingData,
            status: 'pending',
            expiration,
            ws: null // WebSocket will be attached later
        });

        console.log(`Initiated payment session: ${paymentId}`);
        res.json({ paymentId });
    });

    app.post('/api/payment/confirm', async(req, res) => {
        const { paymentId } = req.body;
        if (!paymentId || !paymentSessions.has(paymentId)) {
            return res.status(404).json({ error: 'Invalid or expired payment session.' });
        }

        const session = paymentSessions.get(paymentId);
        if (session.status !== 'pending') {
            return res.status(400).json({ error: 'Payment already processed.' });
        }

        // Notify the waiting client via WebSocket
        if (session.ws && session.ws.readyState === 1) { // 1 means OPEN
            session.ws.send(JSON.stringify({ status: 'confirmed' }));
        }

        // Now, save the booking to the database
        const { booking_type, travel_details, passenger_details, travel_date } = session.bookingData;
        // We assume the user is valid because they initiated the session
        // For production, you'd re-verify the user ID stored in the session
        const userId = jwt.decode(session.bookingData.token).userId;

        try {
            const query = 'INSERT INTO bookings (user_id, booking_type, travel_details, passenger_details, travel_date) VALUES ($1, $2, $3, $4, $5) RETURNING id';
            await db.query(query, [userId, booking_type, JSON.stringify(travel_details), JSON.stringify(passenger_details), travel_date]);

            session.status = 'confirmed';
            res.json({ message: 'Payment confirmed and booking saved.' });

        } catch (error) {
            console.error('Error saving booking after payment:', error);
            if (session.ws && session.ws.readyState === 1) {
                session.ws.send(JSON.stringify({ status: 'failed', error: 'Failed to save booking.' }));
            }
            res.status(500).json({ error: 'Failed to save booking.' });
        }
    });


    // --- END: PAYMENT ENDPOINTS ---

    // --- START: WEB SCRAPING & RESULTS ENDPOINTS ---

    // This endpoint triggers the scraper
    app.post('/api/search-and-scrape', authenticateToken, (req, res) => {
        const { searchType, from, to, date } = req.body;

        if (!searchType || !from || !to || !date) {
            return res.status(400).json({ error: 'Missing search parameters.' });
        }

        // Function to run the python scraper
        const runScraper = () => {
            console.log(`Spawning scraper for: ${searchType}`);
            const pythonProcess = spawn('python', ['scraper.py', searchType, from, to, date]);

            pythonProcess.stdout.on('data', (data) => {
                console.log(`[Scraper STDOUT]: ${data}`);
            });

            pythonProcess.stderr.on('data', (data) => {
                console.error(`[Scraper STDERR]: ${data}`);
            });
        };

        // Clear any existing interval for this search type to avoid multiple running
        if (scrapingIntervals[searchType]) {
            clearInterval(scrapingIntervals[searchType]);
        }

        // Run the scraper immediately
        runScraper();

        // Then run it every 5 minutes (300000 ms)
        scrapingIntervals[searchType] = setInterval(runScraper, 300000);

        res.status(200).json({ message: `Scraping initiated for ${searchType}. Results will be available shortly.` });
    });

    // This endpoint fetches the results from the JSON file
    app.get('/api/results/:type', authenticateToken, async(req, res) => {
        const { type } = req.params;
        const filePath = path.join(__dirname, '..', 'data', `${type}_results.json`);

        try {
            await fsPromise.access(filePath); // Check if the file exists
            const data = await fsPromise.readFile(filePath, 'utf8');
            res.json(JSON.parse(data));
        } catch (error) {
            // If file doesn't exist, it means scraper hasn't run yet or failed
            console.log(`Results file not found for type: ${type}. Sending empty array.`);
            res.json([]);
        }
    });

    // --- END: WEB SCRAPING & RESULTS ENDPOINTS ---


    // --- Auth Endpoints ---
    app.post('/api/register', async(req, res) => {
        const { name, email, password } = req.body;
        if (!name || !email || !password) {
            return res.status(400).json({ error: 'All fields are required.' });
        }
        try {
            const hashedPassword = await bcrypt.hash(password, 10);
            // --- CHANGE: PostgreSQL syntax with RETURNING id
            const query = 'INSERT INTO users (name, email, password) VALUES ($1, $2, $3) RETURNING id';
            const { rows } = await db.query(query, [name, email, hashedPassword]);
            res.status(201).json({ message: 'User registered successfully!', userId: rows[0].id });
        } catch (error) {
            if (error.code === '23505') { // PostgreSQL unique violation error code
                return res.status(409).json({ error: 'Email already exists.' });
            }
            console.error('Registration error:', error);
            res.status(500).json({ error: 'Server error during registration.' });
        }
    });

    app.post('/api/login', async(req, res) => {
        const { email, password, rememberMe } = req.body;
        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password are required.' });
        }
        try {
            // --- CHANGE: PostgreSQL query syntax
            const { rows } = await db.query('SELECT * FROM users WHERE email = $1', [email]);
            const user = rows[0];
            if (!user) {
                return res.status(401).json({ error: 'Email-id not found, Please sign up first' });
            }
            const isMatch = await bcrypt.compare(password, user.password);
            if (!isMatch) {
                return res.status(401).json({ error: 'Invalid password, Enter correct password.' });
            }
            const expiresIn = rememberMe ? '7d' : '1h';
            const token = jwt.sign({ userId: user.id, name: user.name, email: user.email }, JWT_SECRET, { expiresIn });
            res.json({ message: 'Login successful!', token });
        } catch (error) {
            console.error('Login error:', error);
            res.status(500).json({ error: 'Server error during login.' });
        }
    });

    app.post('/api/forgot-password', async(req, res) => {
        const { email } = req.body;
        try {
            const { rows } = await db.query('SELECT * FROM users WHERE email = $1', [email]);
            const user = rows[0];
            if (!user) {
                return res.json({ message: 'If an account with that email exists, a password reset link has been sent.' });
            }
            const resetToken = crypto.randomBytes(32).toString('hex');
            const hashedToken = crypto.createHash('sha256').update(resetToken).digest('hex');
            const tokenExpiry = new Date(Date.now() + 10 * 60 * 1000);

            // --- CHANGE: PostgreSQL UPDATE syntax
            await db.query(
                'UPDATE users SET reset_token = $1, reset_token_expires = $2 WHERE id = $3', [hashedToken, tokenExpiry, user.id]
            );

            const networkIp = getLocalIpAddress();
            const clientPort = 5500;
            const resetUrl = `http://${networkIp}:${clientPort}/index.html?token=${resetToken}`;
            console.log('--- PASSWORD RESET LINK (FOR NETWORK TESTING) ---');
            console.log(`Accessible on your local network at: ${resetUrl}`);
            console.log('--------------------------------------------------');
            res.json({ message: 'If an account with that email exists, a password reset link has been sent.' });
        } catch (error) {
            console.error('Forgot password error:', error);
            res.status(500).json({ error: 'An error occurred.' });
        }
    });
    app.post('/api/reset-password', async(req, res) => {
        const { token, password } = req.body;
        if (!token || !password) {
            return res.status(400).json({ error: 'Token and new password are required.' });
        }
        try {
            const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
            // --- CHANGE: PostgreSQL query syntax and NOW() function
            const { rows } = await db.query(
                'SELECT * FROM users WHERE reset_token = $1 AND reset_token_expires > NOW()', [hashedToken]
            );
            const user = rows[0];
            if (!user) {
                return res.status(400).json({ error: 'Password reset token is invalid or has expired.' });
            }
            const hashedPassword = await bcrypt.hash(password, 10);
            await db.query(
                'UPDATE users SET password = $1, reset_token = NULL, reset_token_expires = NULL WHERE id = $2', [hashedPassword, user.id]
            );
            res.json({ message: 'Password has been reset successfully.' });
        } catch (error) {
            console.error('Reset password error:', error);
            res.status(500).json({ error: 'An error occurred.' });
        }
    });


    // --- TRIP MANAGEMENT ENDPOINTS ---

    // Save a new trip (from AI planner)
    app.post('/api/trips', authenticateToken, async(req, res) => {
        // Expect itinerary_md (markdown) from the client
        const { destination, days, members, itinerary_md } = req.body;
        const userId = req.user.userId;

        if (!destination || !days || !members || !itinerary_md) {
            return res.status(400).json({ error: 'Missing trip data.' });
        }

        // Convert markdown to HTML on the server
        const itinerary_html = marked.parse(itinerary_md);

        const client = await db.connect();
        try {
            await client.query('BEGIN');
            // Save both html and markdown to the database
            const tripQuery = 'INSERT INTO trips (user_id, destination, days, members, itinerary_html, itinerary_md) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id';
            const tripResult = await client.query(tripQuery, [userId, destination, days, members, itinerary_html, itinerary_md]);
            const tripId = tripResult.rows[0].id;

            const collabQuery = 'INSERT INTO trip_collaborators (trip_id, user_id, role) VALUES ($1, $2, $3)';
            await client.query(collabQuery, [tripId, userId, 'owner']); // Set the creator as 'owner'

            await client.query('COMMIT');
            res.status(201).json({ message: 'Trip saved successfully!', tripId: tripId });
        } catch (error) {
            await client.query('ROLLBACK');
            console.error('Error saving trip:', error);
            res.status(500).json({ error: 'Failed to save trip.' });
        } finally {
            client.release();
        }
    });

    // --- BOOKING HISTORY ENDPOINTS ---

    // Save a new booking
    app.post('/api/bookings', authenticateToken, async(req, res) => {
        const { booking_type, travel_details, passenger_details, travel_date } = req.body;
        const userId = req.user.userId;

        if (!booking_type || !travel_details || !passenger_details || !travel_date) {
            return res.status(400).json({ error: 'Missing booking information.' });
        }

        try {
            const query = 'INSERT INTO bookings (user_id, booking_type, travel_details, passenger_details, travel_date) VALUES ($1, $2, $3, $4, $5) RETURNING id';
            const { rows } = await db.query(query, [userId, booking_type, JSON.stringify(travel_details), JSON.stringify(passenger_details), travel_date]);
            res.status(201).json({ message: 'Booking successful!', bookingId: rows[0].id });
        } catch (error) {
            console.error('Error saving booking:', error);
            res.status(500).json({ error: 'Failed to save booking.' });
        }
    });

    // Get all bookings for the logged-in user
    app.get('/api/bookings', authenticateToken, async(req, res) => {
        const userId = req.user.userId;
        try {
            // Also update status of past trips to 'finished'
            await db.query("UPDATE bookings SET status = 'finished' WHERE travel_date < CURRENT_DATE AND status = 'upcoming'");

            const { rows } = await db.query('SELECT * FROM bookings WHERE user_id = $1 ORDER BY travel_date DESC', [userId]);
            res.json(rows);
        } catch (error) {
            console.error('Error fetching bookings:', error);
            res.status(500).json({ error: 'Failed to fetch booking history.' });
        }
    });

    // Cancel a booking
    app.put('/api/bookings/:bookingId/cancel', authenticateToken, async(req, res) => {
        const { bookingId } = req.params;
        const userId = req.user.userId;

        try {
            const query = "UPDATE bookings SET status = 'cancelled' WHERE id = $1 AND user_id = $2 AND status = 'upcoming' RETURNING id";
            const { rows } = await db.query(query, [bookingId, userId]);

            if (rows.length === 0) {
                return res.status(404).json({ error: 'Booking not found or cannot be cancelled.' });
            }
            res.json({ message: 'Booking cancelled successfully.' });
        } catch (error) {
            console.error('Error cancelling booking:', error);
            res.status(500).json({ error: 'Failed to cancel booking.' });
        }
    });

    // --- END BOOKING HISTORY ENDPOINTS ---

    // Get all trips for the logged-in user (owned and collaborated)
    app.get('/api/trips', authenticateToken, async(req, res) => {
        const userId = req.user.userId;
        try {
            const query = `
            SELECT t.*, u.name as owner_name FROM trips t
            JOIN users u ON t.user_id = u.id
            WHERE t.id IN (SELECT trip_id FROM trip_collaborators WHERE user_id = $1)
            ORDER BY t.created_at DESC
        `;
            const { rows: trips } = await db.query(query, [userId]);
            res.json(trips);
        } catch (error) {
            console.error('Error fetching trips:', error);
            res.status(500).json({ error: 'Failed to fetch saved trips.' });
        }
    });

    // Get full details for a single trip
    app.get('/api/trips/:tripId', authenticateToken, async(req, res) => {
        const { tripId } = req.params;
        const userId = req.user.userId;

        try {
            const collabCheck = await db.query(
                'SELECT * FROM trip_collaborators WHERE trip_id = $1 AND user_id = $2', [tripId, userId]
            );
            if (collabCheck.rows.length === 0) {
                return res.status(403).json({ error: 'You do not have permission to view this trip.' });
            }

            const tripDetailsResult = await db.query('SELECT * FROM trips WHERE id = $1', [tripId]);
            const tripDetails = tripDetailsResult.rows[0];

            if (!tripDetails) {
                return res.status(404).json({ error: 'Trip not found.' });
            }

            res.json(tripDetails);

        } catch (error) {
            console.error(`Error fetching details for trip ${tripId}:`, error);
            res.status(500).json({ error: 'Failed to fetch trip details.' });
        }
    });

    // Add this new endpoint to update a trip
    app.put('/api/trips/:tripId', authenticateToken, async(req, res) => {
        const { tripId } = req.params;
        const { destination, days, members, itinerary_md } = req.body;
        const userId = req.user.userId;

        if (!destination || !days || !members || !itinerary_md) {
            return res.status(400).json({ error: 'Missing trip data.' });
        }

        try {
            const collabCheck = await db.query(
                'SELECT * FROM trip_collaborators WHERE trip_id = $1 AND user_id = $2', [tripId, userId]
            );
            if (collabCheck.rows.length === 0) {
                return res.status(403).json({ error: 'You do not have permission to edit this trip.' });
            }

            const itinerary_html = marked.parse(itinerary_md);

            const query = 'UPDATE trips SET destination = $1, days = $2, members = $3, itinerary_html = $4, itinerary_md = $5 WHERE id = $6';
            await db.query(query, [destination, days, members, itinerary_html, itinerary_md, tripId]);

            res.status(200).json({ message: 'Trip updated successfully!' });
        } catch (error) {
            console.error(`Error updating trip ${tripId}:`, error);
            res.status(500).json({ error: 'Failed to update trip.' });
        }
    });

    // Delete or Leave a trip
    app.delete('/api/trips/:tripId', authenticateToken, async(req, res) => {
        const { tripId } = req.params;
        const userId = req.user.userId;

        const client = await db.connect();
        try {
            await client.query('BEGIN');

            const tripOwnerResult = await client.query('SELECT user_id FROM trips WHERE id = $1', [tripId]);
            if (tripOwnerResult.rows.length === 0) {
                await client.query('ROLLBACK');
                return res.status(404).json({ error: 'Trip not found.' });
            }

            const ownerId = tripOwnerResult.rows[0].user_id;

            if (ownerId === userId) {
                // If the user is the owner, delete the entire trip
                await client.query('DELETE FROM trip_collaborators WHERE trip_id = $1', [tripId]);
                await client.query('DELETE FROM trip_items WHERE trip_id = $1', [tripId]);
                await client.query('DELETE FROM trip_expenses WHERE trip_id = $1', [tripId]);
                await client.query('DELETE FROM trips WHERE id = $1', [tripId]);
                await client.query('COMMIT');
                res.status(200).json({ message: 'Trip deleted successfully.' });
            } else {
                // If the user is a collaborator, just remove them from the trip
                await client.query('DELETE FROM trip_collaborators WHERE trip_id = $1 AND user_id = $2', [tripId, userId]);
                await client.query('COMMIT');
                res.status(200).json({ message: 'You have left the trip.' });
            }
        } catch (error) {
            await client.query('ROLLBACK');
            console.error(`Error processing request for trip ${tripId}:`, error);
            res.status(500).json({ error: 'Failed to process your request.' });
        } finally {
            client.release();
        }
    });

    // --- Collaborator Endpoints ---
    app.post('/api/trips/:tripId/collaborators', authenticateToken, async(req, res) => {
        const { tripId } = req.params;
        const { email } = req.body;
        try {
            const { rows } = await db.query('SELECT id FROM users WHERE email = $1', [email]);
            const userToAdd = rows[0];
            if (!userToAdd) {
                return res.status(404).json({ error: 'User with that email not found.' });
            }
            // --- CHANGE: PostgreSQL "upsert" syntax
            const query = `
            INSERT INTO trip_collaborators (trip_id, user_id, role) 
            VALUES ($1, $2, $3) 
            ON CONFLICT (trip_id, user_id) DO NOTHING
        `;
            await db.query(query, [tripId, userToAdd.id, 'editor']);
            res.status(201).json({ message: 'Collaborator added successfully.' });
        } catch (error) {
            console.error('Error adding collaborator:', error);
            res.status(500).json({ error: 'Failed to add collaborator.' });
        }
    });

    server.listen(PORT, '0.0.0.0', () => {
        console.log(`Server is running on http://0.0.0.0:${PORT}`);
    });
}

// ✅ 4. CALL THE ASYNC FUNCTION TO START THE SERVER
startServer().catch(err => {
    console.error("Failed to start server:", err);
});