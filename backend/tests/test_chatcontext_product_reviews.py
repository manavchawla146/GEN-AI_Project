import pytest
import json
import sys
import os
from datetime import date

# Add backend to path (assumes tests live in backend/tests/)
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app
from models import db, User, Product, Review, PetProfile

# -------------------------------------------------------------------
# Fixtures
# -------------------------------------------------------------------
@pytest.fixture
def test_client():
    app = create_app('development')
    app.config.update({
        "TESTING": True,
        "SQLALCHEMY_DATABASE_URI": "sqlite:///:memory:",
        "JWT_SECRET_KEY": "test-secret-key",
        "WTF_CSRF_ENABLED": False,
        "PRESERVE_CONTEXT_ON_EXCEPTION": False
    })

    with app.test_client() as client:
        with app.app_context():
            db.create_all()
            yield client
            db.session.remove()
            db.drop_all()

# Small helper to pretty-print test metadata (ensures visible with pytest -s)
def _print_case(title, endpoint, inputs, expected):
    print("\n" + "-"*80)
    print(title)
    if endpoint:
        print("API Endpoint:", endpoint)
    if inputs is not None:
        try:
            print("Inputs:", json.dumps(inputs, indent=2, default=str))
        except Exception:
            print("Inputs:", inputs)
    if expected is not None:
        try:
            print("Expected:", json.dumps(expected, indent=2, default=str))
        except Exception:
            print("Expected:", expected)
    print("-"*80)

# Helper to print actual response (status + JSON/raw)
def _print_response(resp):
    try:
        status = resp.status_code
    except Exception:
        status = "<no status>"
    print("ACTUAL STATUS:", status)
    try:
        body = resp.get_json()
        print("ACTUAL RESPONSE (json):", json.dumps(body, indent=2, default=str))
    except Exception:
        # fallback to raw text
        try:
            raw = resp.get_data(as_text=True)
            print("ACTUAL RESPONSE (raw):", raw)
        except Exception as e:
            print("ACTUAL RESPONSE: <unable to read>", str(e))
    print("-"*80)

# -------------------------------------------------------------------
# 1. SIGNUP / LOGIN
# -------------------------------------------------------------------
def test_signup_user1_success(test_client):
    title = "1.1 Test Case: User Signup - Success (User1)"
    endpoint = "POST /api/auth/signup"
    payload = {"full_name": "Sayan Test", "email": "sayan@new.com", "password": "StrongPassword123"}
    expected = {"status_code": 201, "message": "Signup successful!", "access_token_present": True}
    _print_case(title, endpoint, payload, expected)

    resp = test_client.post('/api/auth/signup', data=json.dumps(payload), content_type='application/json')
    _print_response(resp)

    data = resp.get_json()
    assert resp.status_code == 201
    assert data.get('message') and "Signup" in data.get('message')
    assert 'access_token' in data

def test_signup_user2_success(test_client):
    title = "1.2 Test Case: User Signup - Success (User2)"
    endpoint = "POST /api/auth/signup"
    payload = {"full_name": "Another User", "email": "another@test.com", "password": "AnotherPass123"}
    expected = {"status_code": 201, "message": "Signup successful!", "access_token_present": True}
    _print_case(title, endpoint, payload, expected)

    resp = test_client.post('/api/auth/signup', data=json.dumps(payload), content_type='application/json')
    _print_response(resp)

    data = resp.get_json()
    assert resp.status_code == 201
    assert 'access_token' in data

def test_signup_duplicate_email_fail(test_client):
    title = "1.3 Test Case: Signup Duplicate Email - Fail"
    endpoint = "POST /api/auth/signup"
    # Pre-insert user via DB
    with test_client.application.app_context():
        u = User(full_name="Exists", email="dup@test.com", role="customer")
        u.set_password("pass")
        db.session.add(u)
        db.session.commit()

    payload = {"full_name": "Copy Cat", "email": "dup@test.com", "password": "pass"}
    expected = {"status_code": 400}
    _print_case(title, endpoint, payload, expected)

    resp = test_client.post('/api/auth/signup', data=json.dumps(payload), content_type='application/json')
    _print_response(resp)

    assert resp.status_code == 400

def test_login_success(test_client):
    title = "1.4 Test Case: Login - Success"
    endpoint = "POST /api/auth/login"
    with test_client.application.app_context():
        u = User(full_name="Login User", email="login@test.com", role="customer")
        u.set_password("correct_password")
        db.session.add(u)
        db.session.commit()

    payload = {"email": "login@test.com", "password": "correct_password"}
    expected = {"status_code": 200, "access_token_present": True}
    _print_case(title, endpoint, payload, expected)

    resp = test_client.post('/api/auth/login', data=json.dumps(payload), content_type='application/json')
    _print_response(resp)

    data = resp.get_json()
    assert resp.status_code == 200
    assert 'access_token' in data

def test_login_wrong_password_fail(test_client):
    title = "1.5 Test Case: Login - Wrong Password (Fail)"
    endpoint = "POST /api/auth/login"
    with test_client.application.app_context():
        u = User(full_name="Login User2", email="login2@test.com", role="customer")
        u.set_password("correct_password")
        db.session.add(u)
        db.session.commit()

    payload = {"email": "login2@test.com", "password": "WRONG_PASSWORD"}
    expected = {"status_code": 401}
    _print_case(title, endpoint, payload, expected)

    resp = test_client.post('/api/auth/login', data=json.dumps(payload), content_type='application/json')
    _print_response(resp)

    assert resp.status_code == 401

def test_login_nonexistent_user_fail(test_client):
    title = "1.6 Test Case: Login - Non-existent User (Fail)"
    endpoint = "POST /api/auth/login"
    payload = {"email": "noone@nowhere.com", "password": "whatever"}
    expected = {"status_code": 401}
    _print_case(title, endpoint, payload, expected)

    resp = test_client.post('/api/auth/login', data=json.dumps(payload), content_type='application/json')
    _print_response(resp)

    assert resp.status_code in (401, 404)

# -------------------------------------------------------------------
# 2. PRODUCTS & LISTING
# -------------------------------------------------------------------
def test_product_list_and_detail_success(test_client):
    title = "2.1 Test Case: Create Products + List + Detail - Success"
    endpoint_list = "GET /api/products"
    endpoint_detail = "GET /api/products/{id}"

    with test_client.application.app_context():
        p1 = Product(name="Kibble", sku="K-1", price=10, stock=5, category_name="Food", pet_type="Dog", main_image_url="x")
        p2 = Product(name="Bone", sku="B-1", price=5, stock=20, category_name="Toys", pet_type="Dog", main_image_url="y")
        db.session.add_all([p1, p2])
        db.session.commit()
        pid = p1.product_id

    _print_case(title, endpoint_list, {"created": ["Kibble", "Bone"]}, {"total": 2})
    resp = test_client.get('/api/products')
    _print_response(resp)

    data = resp.get_json()
    assert resp.status_code == 200
    assert data.get('total', len(data.get('items', []))) == 2

    _print_case("Product Detail (Kibble)", endpoint_detail.format(id=pid), {"product_id": pid}, {"name": "Kibble"})
    resp2 = test_client.get(f'/api/products/{pid}')
    _print_response(resp2)

    assert resp2.status_code == 200
    d2 = resp2.get_json()
    assert d2.get('name') in ("Kibble", "Kibble")

def test_product_not_found_404(test_client):
    title = "2.2 Test Case: Product Not Found - Fail (404)"
    endpoint = "GET /api/products/99999"
    _print_case(title, endpoint, {"product_id": 99999}, {"status_code": 404})

    resp = test_client.get('/api/products/99999')
    _print_response(resp)
    assert resp.status_code == 404

# -------------------------------------------------------------------
# 3. REVIEWS
# -------------------------------------------------------------------
def _signup_and_get_token(client, email, password, full_name="Temp"):
    # Use signup (prefers to call signup endpoint so same flow used)
    payload = {"full_name": full_name, "email": email, "password": password}
    resp = client.post('/api/auth/signup', data=json.dumps(payload), content_type='application/json')
    # print actual signup response for debugging
    _print_response(resp)
    if resp.status_code not in (200, 201):
        # fallback to direct DB create
        with client.application.app_context():
            u = User(full_name=full_name, email=email, role="customer")
            u.set_password(password)
            db.session.add(u)
            db.session.commit()
        resp = client.post('/api/auth/login', data=json.dumps({"email": email, "password": password}), content_type='application/json')
        _print_response(resp)

    data = resp.get_json() or {}
    token = data.get('access_token') or data.get('accessToken') or data.get('token')
    return token

def test_add_review_success_and_invalid_rating(test_client):
    title_success = "3.1 Test Case: Add Review - Success"
    title_invalid = "3.2 Test Case: Add Review - Invalid Rating (Fail)"

    # create product
    with test_client.application.app_context():
        p = Product(name="Reviewable Item", sku="R-1", price=10, stock=10, category_name="Misc", pet_type="Bird", main_image_url="img")
        db.session.add(p)
        db.session.commit()
        pid = p.product_id

    # signup/login user and get token
    token = _signup_and_get_token(test_client, "reviewer@test.com", "revpass", "Reviewer")

    # success review
    payload_ok = {"rating": 5, "comment": "Great product for my parrot!"}
    _print_case(title_success, f"POST /api/products/{pid}/reviews", payload_ok, {"status_code": 201, "success": True})
    resp = test_client.post(f'/api/products/{pid}/reviews',
                            data=json.dumps(payload_ok),
                            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"})
    _print_response(resp)
    assert resp.status_code == 201
    assert resp.get_json().get('success') in (True, 'true', 'True')

    # invalid rating (6) -> 400
    payload_bad = {"rating": 6, "comment": "Too good!"}
    _print_case(title_invalid, f"POST /api/products/{pid}/reviews", payload_bad, {"status_code": 400})
    resp2 = test_client.post(f'/api/products/{pid}/reviews',
                             data=json.dumps(payload_bad),
                             headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"})
    _print_response(resp2)
    assert resp2.status_code == 400

# -------------------------------------------------------------------
# 4. CHAT CONTEXT
# -------------------------------------------------------------------
def test_chat_context_success_and_no_auth(test_client):
    title_success = "4.1 Test Case: Chat Context - Success"
    title_noauth = "4.2 Test Case: Chat Context - No Auth (Fail 401)"

    # create user + pet, then create token
    with test_client.application.app_context():
        user = User(full_name="Chat User", email="chat@test.com", role="customer")
        user.set_password("chatpass")
        db.session.add(user)
        db.session.commit()

        pet = PetProfile(
            user_id=user.user_id,
            name="Simba",
            pet_type="Cat",
            breed="Persian",
            date_of_birth=date(2022,5,20)
        )
        db.session.add(pet)
        db.session.commit()

    # login to get token
    resp_login = test_client.post(
        '/api/auth/login',
        data=json.dumps({"email": "chat@test.com", "password": "chatpass"}),
        content_type='application/json'
    )
    print("\n### LOGIN RESPONSE ###")
    _print_response(resp_login)

    assert resp_login.status_code == 200
    token = resp_login.get_json().get('access_token')

    # SUCCESS CASE
    _print_case(
        title_success,
        "GET /api/chat-context",
        {"Authorization": "Bearer <token>"},
        {"status_code": 200, "pets_first_name": "Simba"}
    )

    resp = test_client.get(
        '/api/chat-context',
        headers={"Authorization": f"Bearer {token}"}
    )

    print("\n### ACTUAL SUCCESS RESPONSE ###")
    _print_response(resp)
    assert resp.status_code == 200
    data = resp.get_json()
    assert data.get('pets') and data['pets'][0]['name'] == "Simba"

    # FAILURE CASE — No Auth
    _print_case(
        title_noauth,
        "GET /api/chat-context (no header)",
        {},
        {"status_code": 401}
    )

    resp2 = test_client.get('/api/chat-context')

    print("\n### ACTUAL UNAUTHORIZED RESPONSE ###")
    _print_response(resp2)
    assert resp2.status_code == 401


# -------------------------------------------------------------------
# End
# -------------------------------------------------------------------
