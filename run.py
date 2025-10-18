import os
import subprocess
import webbrowser
import http.server
import socketserver
import threading
import time
import sys
import socket
from datetime import datetime

# --- Configuration ---
CLIENT_DIR = "frontend"
SERVER_DIR = "backend"
SERVER_FILE = "server.js"
CLIENT_PORT = 5500
NODE_PORT = 3000
LOGS_DIR = "logs"

def get_local_ip():
    """Gets the local IP address of the machine."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('10.255.255.255', 1))
        IP = s.getsockname()[0]
    except Exception:
        IP = '127.0.0.1'
    finally:
        s.close()
    return IP

# --- UPDATED: Now adds a timestamp and tag to each log line ---
def log_stream(stream, log_file, tag):
    """Reads a stream line by line, adds a prefix, and writes to both stdout and a log file."""
    try:
        for line in iter(stream.readline, b''):
            decoded_line = line.decode('utf-8').strip()
            if decoded_line:  # Only process non-empty lines
                timestamp = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
                log_line = f"[{timestamp}] [{tag}] {decoded_line}\n"
                sys.stdout.write(log_line)
                log_file.write(log_line)
                log_file.flush()
    except Exception as e:
        print(f"Log stream error: {e}")
    finally:
        stream.close()

def start_node_server_and_log(log_file):
    """Starts the Node.js server and captures its output."""
    print(f"Starting Node.js server from '{SERVER_DIR}'...")
    try:
        node_process = subprocess.Popen(
            ["node", SERVER_FILE], 
            cwd=SERVER_DIR, 
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            shell=sys.platform.startswith('win')
        )
        
        # Pass the "[BACKEND]" tag to the logging threads
        stdout_thread = threading.Thread(target=log_stream, args=(node_process.stdout, log_file, "BACKEND"))
        stderr_thread = threading.Thread(target=log_stream, args=(node_process.stderr, log_file, "BACKEND"))
        stdout_thread.daemon = True
        stderr_thread.daemon = True
        stdout_thread.start()
        stderr_thread.start()
        
        print(f"Node.js server process started (PID: {node_process.pid})")
        return node_process
        
    except Exception as e:
        print(f"An error occurred while starting the Node.js server: {e}")
        return None

# --- UPDATED: Now logs frontend server requests ---
def start_frontend_server(log_file):
    """Starts a custom HTTP server that logs requests to the main log file."""
    
    # This custom handler will format and write logs for every frontend request
    class CustomHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=CLIENT_DIR, **kwargs)

        def log_message(self, format, *args):
            timestamp = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
            log_line = f"[{timestamp}] [FRONTEND] {self.address_string()} - {format % args}\n"
            sys.stdout.write(log_line)
            log_file.write(log_line)
            log_file.flush()

    httpd = socketserver.TCPServer(("", CLIENT_PORT), CustomHandler)
    print(f"Starting frontend server for '{CLIENT_DIR}' on http://127.0.0.1:{CLIENT_PORT}")
    
    server_thread = threading.Thread(target=httpd.serve_forever)
    server_thread.daemon = True
    server_thread.start()
    
    return httpd

if __name__ == "__main__":
    node_process = None
    log_file = None
    httpd = None
    
    try:
        # --- CHANGE: Create logs dir and open the single log file here ---
        os.makedirs(LOGS_DIR, exist_ok=True)
        log_file_path = os.path.join(LOGS_DIR, "log.log")
        log_file = open(log_file_path, 'w', encoding='utf-8')

        print(f"Logging all activity to '{log_file_path}' (will be overwritten on next run).")
        
        # Pass the log file handle to both server functions
        node_process = start_node_server_and_log(log_file)
        if node_process:
            httpd = start_frontend_server(log_file)
            
            time.sleep(2)

            website_url = f"http://127.0.0.1:{CLIENT_PORT}/index.html"
            print(f"Opening website at {website_url}...")
            webbrowser.open_new_tab(website_url)

            local_ip = get_local_ip()

            print("\n-----------------------------------------")
            print("Your application is now running!")
            print(f"Frontend is on: http://127.0.0.1:{CLIENT_PORT}")
            print(f"           or: http://{local_ip}:{CLIENT_PORT} (on your local network)")
            print(f"Backend is on:  http://127.0.0.1:{NODE_PORT}")
            print("Press Ctrl+C in this terminal to stop both servers.")
            print("-----------------------------------------")

            node_process.wait()

    except KeyboardInterrupt:
        print("\nShutting down servers...")
    
    finally:
        if node_process:
            print("Stopping Node.js server...")
            node_process.terminate()
        if log_file:
            log_file.close()
        if httpd:
            print("Stopping frontend server...")
            httpd.shutdown()
        
        print("Servers have been stopped. Goodbye!")