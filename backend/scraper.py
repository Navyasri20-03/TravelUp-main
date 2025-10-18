# In scraper.py
import sys
import json
import time
import random
from datetime import datetime

def scrape_data(search_type, origin, destination, travel_date):
    """
    Simulates scraping data and returns a list of dictionaries.
    Replace the content of this function with your actual scraping logic
    using libraries like BeautifulSoup or Selenium.
    """
    print(f"[{datetime.now()}] Scraping '{search_type}' from '{origin}' to '{destination}' for date '{travel_date}'...")
    
    results = []
    # Simulate finding between 5 to 10 results
    for i in range(random.randint(5, 10)):
        if search_type == 'bus':
            bus_operators = [
                'Orange Travels', 'GreenLine Express', 'Morning Star', 'VRL Travels', 'SRS Travels', 
                'Kallada Travels', 'Parveen Travels', 'Neeta Travels', 'Kesineni Travels', 'KPN Travels',
                'Sharma Transports', 'Prasanna Purple', 'Patel Tours & Travels', 'Seabird Tourists',
                'Hebron Transports', 'KSRTC (Karnataka)', 'APSRTC (Andhra Pradesh)', 'TSRTC (Telangana)',
                'SETC (Tamil Nadu)', 'MSRTC (Maharashtra)', 'GSRTC (Gujarat)', 'RSRTC (Rajasthan)',
                'UPSRTC (Uttar Pradesh)', 'Zingbus', 'IntrCity SmartBus', 'Sleeper Coaches', 'Volvo Multi-Axle',
                'Scania A/C Seater', 'Bharat Benz AC', 'Ashok Leyland Express', 'Eicher Executive',
                'Mahalaxmi Travels', 'Shrinath Travel Agency', 'Paulo Travels', 'Hans Travels',
                'City Land Travels', 'Laxmi Holidays', 'Choudhary Travels', 'Ganga Travels',
                'Raj Ratan Tours', 'Royal Cruiser', 'Dolphin Bus Service', 'Safar Express',
                'New Golden Travels', 'Shree Khurana Travels', 'Mahendra Travels', 'Saini Travels',
                'National Travels', 'Jakhar Travels', 'Rathimeena Travels'
            ]
            results.append({
                "name": f"{random.choice(bus_operators)} A/C Sleeper",
                "price": f"₹{random.randint(800, 2500)}",
                "rating": round(random.uniform(3.5, 4.9), 1),
                "departure": f"{random.randint(18, 23)}:{random.choice(['00', '15', '30', '45'])}",
                "arrival": f"{random.randint(5, 11)}:{random.choice(['00', '15', '30', '45'])}"
            })
        elif search_type == 'flight':
            # This is the updated list focusing on domestic Indian airlines
            airlines = [
                'IndiGo', 'Vistara', 'Air India', 'SpiceJet', 'Akasa Air', 'Air India Express',
                'Alliance Air', 'Star Air', 'Fly91', 'Go First (relaunch pending)'
            ]
            results.append({
                "name": f"{random.choice(airlines)} {random.randint(100, 999)}",
                "price": f"₹{random.randint(3000, 9500)}",
                "rating": round(random.uniform(4.0, 4.9), 1),
                "departure": f"{random.randint(5, 23)}:{random.choice(['00', '15', '30', '45'])}",
                "arrival": f"{random.randint(int(time.time() % 24), 23)}:{random.choice(['00', '15', '30', '45'])}"
            })
        elif search_type == 'train':
            train_names = [
                'Shatabdi Express', 'Rajdhani Express', 'Duronto Express', 'Tejas Express', 'Garib Rath', 
                'Humsafar Express', 'Vande Bharat Express', 'Gatimaan Express', 'Sampark Kranti', 'Yuva Express',
                'Jan Shatabdi', 'Double Decker Express', 'Uday Express', 'Kalka Mail', 'Poorva Express',
                'Mumbai Rajdhani', 'August Kranti Rajdhani', 'Howrah Rajdhani', 'Chennai Express', 'Grand Trunk Express',
                'Tamil Nadu Express', 'Kerala Express', 'Karnataka Express', 'Andhra Pradesh Express', 'Telangana Express',
                'Goa Express', 'Konark Express', 'Coromandel Express', 'Brindavan Express', 'Lalbagh Express',
                'Vaigai Express', 'Pallavan Express', 'Deccan Queen', 'Flying Ranee', 'Golden Temple Mail',
                'Paschim Express', 'Falaknuma Express', 'Charminar Express', 'Godavari Express', 'Himalayan Queen',
                'Malabar Express', 'Mangala Lakshadweep', 'Netravati Express', 'Island Express', 'Kanyakumari Express',
                'Hampi Express', 'Golconda Express', 'Rayalaseema Express', 'Venkatadri Express', 'Pushpak Express'
            ]
            results.append({
                "name": f"{random.choice(train_names)} ({random.randint(12000, 12999)})",
                "price": f"₹{random.randint(400, 3500)}",
                "rating": round(random.uniform(3.8, 4.8), 1),
                "departure": f"{random.randint(5, 23)}:{random.choice(['05', '10', '25', '55'])}",
                "arrival": f"{random.randint(6, 22)}:{random.choice(['05', '10', '25', '55'])}"
            })
        elif search_type == 'hotel':
            hotel_names = [
                'Taj Mahal Palace', 'The Oberoi', 'ITC Grand Chola', 'Leela Palace', 'Hyatt Regency', 
                'Radisson Blu', 'Lemon Tree Premier', 'Trident Hotel', 'The Park', 'Novotel', 'Marriott',
                'Sheraton Grand', 'Westin', 'Four Seasons', 'St. Regis', 'Ritz-Carlton', 'JW Marriott',
                'Hilton', 'DoubleTree by Hilton', 'Conrad Hotels', 'Fairmont', 'Sofitel', 'Pullman',
                'Mövenpick', 'Swissôtel', 'Clarks Exotica', 'The Lalit', 'Fortune Park', 'Welcomhotel by ITC',
                'Vivanta by Taj', 'Ginger Hotels', 'FabHotels', 'Treebo Hotels', 'OYO Rooms',
                'Ibis Hotels', 'Mercure', 'Country Inn & Suites', 'Ramada by Wyndham', 'Holiday Inn',
                'Crowne Plaza', 'InterContinental', 'Park Plaza', 'The Residency Towers', 'Savera Hotel',
                'GRT Grand', 'Accord Metropolitan', 'Sayaji Hotel', 'Sarovar Portico', 'Roseate House',
                'Andaz Delhi', 'Shangri-La'
            ]
            results.append({
                "name": f"{random.choice(hotel_names)}",
                "price": f"₹{random.randint(4000, 15000)} / night",
                "rating": round(random.uniform(4.2, 5.0), 1),
                "location": f"{random.choice(['City Center', 'Near Airport', 'Business District', 'Beach Side'])}"
            })
            
    return results

if __name__ == "__main__":
    # Arguments from Node.js: script_name.py, search_type, origin, destination, date
    if len(sys.argv) < 5:
        print("Usage: python scraper.py <type> <origin> <destination> <date>")
        sys.exit(1)
        
    search_type = sys.argv[1]
    origin = sys.argv[2]
    destination = sys.argv[3]
    travel_date = sys.argv[4]

    # Run the scraper
    data = scrape_data(search_type, origin, destination, travel_date)

    # Define the output file based on the search type
    output_file = f"../data/{search_type}_results.json"
    
    # Create a 'data' directory if it doesn't exist
    import os
    os.makedirs(os.path.dirname(output_file), exist_ok=True)

    # Write the data to the JSON file
    with open(output_file, 'w') as f:
        json.dump(data, f, indent=4)
        
    print(f"Successfully scraped and saved {len(data)} results to {output_file}")