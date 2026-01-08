🚀 Backend Setup Guide
Follow these steps to get the backend server running on your local machine.

1. Navigate to the Backend Directory
Open your terminal or command prompt and change to the backend directory:

Bash

cd backend
2. Create & Activate Virtual Environment
We'll use a virtual environment named venv to keep our project's packages separate.

(Note: Make sure you do not push the venv folder to GitHub! The .gitignore file should contain a line with just venv/)

On macOS or Linux
Bash

# Create the environment
python3 -m venv venv

# Activate the environment
source venv/bin/activate
On Windows
Bash

# Create the environment
python -m venv venv

# Activate (Command Prompt)
.\venv\Scripts\activate.bat

# Activate (PowerShell)
.\venv\Scripts\Activate.ps1
(You'll know it's active when you see (venv) at the start of your terminal prompt.)

3. Install Dependencies
With your virtual environment active, install all the required Python packages:

Bash

pip install -r requirements.txt
4. One-Time Database Setup
These steps initialize your database. You only need to do this the very first time.

Bash

# Create the directory to hold the database file
mkdir database

# 1. Initialize the migrations folder (one-time only)
flask db init


# 2 Down to db version
flask db stamp 6824450cec8d

# 3. Apply the migration to create your tables
flask db upgrade

5. Create Default Admin User
Run our custom command to create the default admin account:

Bash

flask create-admin
You should see a message confirming the admin was created or already exists.

6. Run the Application
You're all set! Start the Flask server:

Bash

# This runs the app in debug mode
flask run
7. Access the Server
The backend server is now running and accessible at: http://127.0.0.1:5000

🔄 How to Update the Database (Ongoing Development)
From now on, every time you change your models.py file (e.g., add a new column), you must run these two commands to safely update your database without losing data:

Bash

# 1. Generate a new migration script
flask db migrate -m "A short message about what you changed"

# 2. Apply the changes to the database
flask db upgrade