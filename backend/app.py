import os
import click 
from flask import Flask, jsonify, send_from_directory, request, make_response
from flask.cli import with_appcontext  
from flask_cors import CORS
from models import db, User
from config import config
from flask_jwt_extended import JWTManager
from user_backend.apis.resources import register_resources
from auth import mail
from admin_backend.routes import api_bp as admin_api_bp
from user_backend.apis.chat_context import chat_context_bp
from werkzeug.security import generate_password_hash
from flask_migrate import Migrate
import logging
import sys

migrate = Migrate()

def create_app(config_name='development'):
    # Configure basic logging to ensure debug messages are always visible
    logging.basicConfig(level=logging.DEBUG, stream=sys.stdout, format='%(asctime)s - %(levelname)s - %(message)s')
    logging.debug("create_app function started.")
    app = Flask(__name__)
    app.config.from_object(config[config_name])
    app.config["JWT_SECRET_KEY"] = "super-secret-key"
    app.config["JWT_TOKEN_LOCATION"] = ["headers"] 
    app.config["JWT_HEADER_NAME"] = "Authorization"
    app.config["JWT_HEADER_TYPE"] = "Bearer"
    app.config["JWT_ACCESS_COOKIE_PATH"] = "/"
    app.config["JWT_COOKIE_CSRF_PROTECT"] = False  
    app.config["JSON_SORT_KEYS"] = False

    # Explicitly configure Flask's app.logger
    app.logger.setLevel(logging.DEBUG)
    if not app.logger.handlers:
        handler = logging.StreamHandler(sys.stdout)
        handler.setLevel(logging.DEBUG)
        app.logger.addHandler(handler)

    app.debug = True # Explicitly enable debug mode

    # --- Define BOTH upload folders ---
    # 1. For user-facing uploads
    app.config['USER_UPLOAD_FOLDER'] = os.path.join(app.root_path, 'user_backend', 'static', 'uploads')
    # 2. For admin-only uploads (this path matches your 'serve_admin_uploads')
    app.config['ADMIN_UPLOAD_FOLDER'] = os.path.join(app.root_path, 'static', 'uploads')
     # ---  team profile folder ---
    app.config['TEAM_PROFILE_FOLDER'] = os.path.join(app.root_path, 'user_backend', 'static', 'team_profile')

    
    # ✉️ Mail Config for local (MailHog)
    app.config["MAIL_SERVER"] = "localhost"
    app.config["MAIL_PORT"] = 1025
    app.config["MAIL_USE_TLS"] = False
    app.config["MAIL_USE_SSL"] = False
    app.config["MAIL_USERNAME"] = None
    app.config["MAIL_PASSWORD"] = None
    app.config["MAIL_DEFAULT_SENDER"] = "no-reply@pettry.local"

    # --- Ensure BOTH folders exist ---
    os.makedirs(app.config['USER_UPLOAD_FOLDER'], exist_ok=True)
    os.makedirs(app.config['ADMIN_UPLOAD_FOLDER'], exist_ok=True)
    # --- Initialize extensions with app ---
    db.init_app(app)
    migrate.init_app(app, db)
    CORS(app,
     resources={r"/api/*": {"origins": [
         "http://localhost:3000",
         "http://localhost:5173",
         "http://localhost:5174",
         "http://127.0.0.1:5173",
         "http://127.0.0.1:5174",
         "http://localhost:57425",
         "https://editor.swagger.io",
     ]}},
     supports_credentials=True)
    
    @app.before_request
    def handle_options_preflight():
        if request.method == 'OPTIONS':
            resp = make_response()
            origin = request.headers.get('Origin', '*')
            resp.headers['Access-Control-Allow-Origin'] = origin
            resp.headers['Access-Control-Allow-Credentials'] = 'true'
            resp.headers['Access-Control-Allow-Headers'] = 'Authorization,Content-Type,X-Requested-With,Accept'
            resp.headers['Access-Control-Allow-Methods'] = 'GET,POST,PUT,PATCH,DELETE,OPTIONS,HEAD'
            return resp, 200
    jwt = JWTManager(app)
    mail.init_app(app)

    # --- Register blueprints ---
    print("Attempting to register admin_api_bp blueprint.")
    logging.debug("Registering admin_api_bp blueprint.")
    app.register_blueprint(admin_api_bp, url_prefix="/api/admin")
    
    app.register_blueprint(chat_context_bp)

    # --- Register user-related routes & auth_bp (handled inside register_resources) ---
    register_resources(app)

    # --- Register CLI commands ---
    app.cli.add_command(create_admin_command) 

    # --- Routes ---
    @app.route('/') 
    def home():
        return jsonify({"message": "Backend running and DB connected!"})

    @app.route('/static/uploads/<path:filename>')
    def uploaded_file(filename):
        """
        Serve uploads: try user uploads first, then admin/global uploads.
        This prevents profile images saved under user_backend/static/uploads
        from being looked up only in the global folder.
        """
        user_folder = app.config.get('USER_UPLOAD_FOLDER') or os.path.join(app.root_path, 'user_backend', 'static', 'uploads')
        admin_folder = app.config.get('ADMIN_UPLOAD_FOLDER') or os.path.join(app.root_path, 'static', 'uploads')

        # Normalise path to avoid directory traversal issues
        user_path = os.path.join(user_folder, filename)
        admin_path = os.path.join(admin_folder, filename)

        app.logger.debug("Looking for upload: %s", filename)
        app.logger.debug("Checking user folder: %s", user_path)
        if os.path.exists(user_path) and os.path.isfile(user_path):
            app.logger.debug("Found in USER_UPLOAD_FOLDER: %s", user_path)
            return send_from_directory(user_folder, filename)

        app.logger.debug("Checking admin folder: %s", admin_path)
        if os.path.exists(admin_path) and os.path.isfile(admin_path):
            app.logger.debug("Found in ADMIN_UPLOAD_FOLDER: %s", admin_path)
            return send_from_directory(admin_folder, filename)

        app.logger.warning("Upload not found in either folder: %s", filename)
        # Return 404 if not found in either location
        return ("", 404)

    @app.route('/static/team_profile/<path:filename>')
    def serve_team_profile(filename):
       folder = os.path.join(app.root_path, 'user_backend', 'static', 'team_profile')
       print("📁 Serving from:", folder)  # Debug check
       return send_from_directory(folder, filename)
    
    return app


# --- CLI Commands ---

def create_default_admin():
    """Create a default admin account if it doesn't exist"""
    admin_email = "admin@dummy.com"
    admin_password = "pettry"

    try:
        existing_admin = User.query.filter_by(email=admin_email).first()
        if not existing_admin:
            admin = User(
                is_admin=True,
                full_name="Pettry Admin",
                email=admin_email,
                role="admin",
                password=generate_password_hash(admin_password)
            )
            db.session.add(admin)
            db.session.commit()
            print("🟢 Default admin created.")
        else:
            print("ℹ️ Default admin already exists.")
    except Exception as e:
        print(f"❌ Error creating admin: {e}")
        print("ℹ️ (This might be because the db isn't upgraded. Run 'flask db upgrade' first.)")


@click.command("create-admin")
@with_appcontext
def create_admin_command():
    """Creates the default admin user."""
    create_default_admin()


# --- Create and run app ---

app = create_app()

if __name__ == "__main__":
    # Force debug mode on when running directly
    app.run(debug=True)
else:
    # If run via `flask run`, still enable debug if not explicitly set
    if not os.environ.get("FLASK_DEBUG"):
        os.environ["FLASK_DEBUG"] = "1"
        os.environ["FLASK_ENV"] = "development"