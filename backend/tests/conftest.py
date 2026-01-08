import os
import sysimport pytest
from app import create_app
from flask_jwt_extended import create_access_token

@pytest.fixture
def client():
    app = create_app()
    app.config["TESTING"] = True

    with app.test_client() as client:
        yield client

@pytest.fixture
def access_token(client):
    # Use the same app instance that the client fixture created
    with client.application.app_context():
        token = create_access_token(identity="4")
    return token
  
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app import create_app   
from models import db, User
from flask_jwt_extended import create_access_token

@pytest.fixture(scope="function")
def test_app():
    app = create_app(config_name='development')
    app.config['TESTING'] = True
    app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///:memory:'
    app.config['JWT_SECRET_KEY'] = 'test-secret'
    os.makedirs(app.config.get('ADMIN_UPLOAD_FOLDER', os.path.join(app.root_path, 'static', 'uploads')), exist_ok=True)
    
    with app.app_context():
        db.create_all()
    
    yield app

    with app.app_context():
        db.session.remove()
        db.drop_all()

@pytest.fixture(scope="function")
def client(test_app):
    return test_app.test_client()

@pytest.fixture(scope="function")
def normal_user(test_app):
    with test_app.app_context():
        user = User(
            full_name="Test User",
            email="user@test.com",
            is_admin=False,
            role="user"
        )
        try:
            user.set_password("user")
        except:
            if hasattr(user, "password"):
                user.password = "user"

        db.session.add(user)
        db.session.commit()
        return user.user_id

@pytest.fixture(scope="function")
def admin_user(test_app):
    with test_app.app_context():
        admin = User(full_name="Test Admin", email="admin@test.com", is_admin=True, role="admin")
        try:
            admin.set_password("test")
        except Exception:
            if hasattr(admin, "password"):
                admin.password = "test"
        db.session.add(admin)
        db.session.commit()
        return admin.user_id

@pytest.fixture(scope="function")
def non_admin_headers(normal_user, test_app):
    with test_app.app_context():
        token = create_access_token(
            identity=str(normal_user), 
            additional_claims={"is_admin": False}
        )
    return {"Authorization": f"Bearer {token}"}

@pytest.fixture(scope="function")
def auth_headers(admin_user, test_app):
    with test_app.app_context():
        token = create_access_token(identity=str(admin_user), additional_claims={"is_admin": True})
    return {"Authorization": f"Bearer {token}"}
