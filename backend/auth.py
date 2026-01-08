import os
from flask import Blueprint, request, jsonify, current_app
from models import db, User
from datetime import datetime, timedelta
from flask_jwt_extended import create_access_token, decode_token
from flask_mail import Message, Mail

from google.oauth2 import id_token
from google.auth.transport import requests as google_requests

auth_bp = Blueprint('auth_bp', __name__)
mail = Mail()


def generate_customer_code():
    last_user = User.query.order_by(User.user_id.desc()).first()
    next_id = (last_user.user_id + 1) if last_user else 1
    return f"CUST{next_id:03d}"


@auth_bp.route('/api/auth/signup', methods=['POST'])
def signup():
    data = request.get_json() or {}
    full_name = data.get('fullName') or data.get('full_name')
    email = data.get('email')
    password = data.get('password')

    if not full_name or not email or not password:
        return jsonify({"error": "Missing required fields"}), 400

    if User.query.filter_by(email=email).first():
        return jsonify({"error": "Email already registered"}), 400

    user = User(
        full_name=full_name,
        email=email,
        role='customer',
        customer_code=generate_customer_code(),
        is_admin=False
        # is_active from model default
    )
    user.set_password(password)
    db.session.add(user)
    db.session.commit()

    access_token = create_access_token(
        identity=str(user.user_id),
        additional_claims={"role": user.role, "is_admin": user.is_admin}
    )

    return jsonify({
        "message": "Signup successful!",
        "access_token": access_token,
        "user": {
            "id": user.user_id,
            "full_name": user.full_name,
            "email": user.email,
            "role": user.role,
            "is_admin": user.is_admin
        }
    }), 201


@auth_bp.route('/api/auth/login', methods=['POST'])
def login():
    data = request.get_json() or {}
    email = data.get('email')
    password = data.get('password')

    if not email or not password:
        return jsonify({"error": "Email and password are required"}), 400

    user = User.query.filter_by(email=email).first()

    if not user or not user.password or not user.check_password(password):
        return jsonify({"error": "Invalid email or password"}), 401

    # Block inactive users
    if not getattr(user, "is_active", True):
        return jsonify({
            "error": "Your account has been deactivated. Please contact support."
        }), 403

    user.last_login = datetime.utcnow()
    db.session.commit()

    access_token = create_access_token(
        identity=str(user.user_id),
        additional_claims={"role": user.role, "is_admin": user.is_admin}
    )

    return jsonify({
        "message": "Login successful",
        "access_token": access_token,
        "user": {
            "id": user.user_id,
            "full_name": user.full_name,
            "email": user.email,
            "role": user.role,
            "is_admin": user.is_admin
        }
    }), 200


@auth_bp.route('/api/auth/google-login', methods=['POST'])
def google_login():
    data = request.get_json() or {}
    token = data.get('credential')

    GOOGLE_CLIENT_ID = os.environ.get('GOOGLE_CLIENT_ID', 'YOUR_GOOGLE_CLIENT_ID_HERE')

    if not token:
        return jsonify({"error": "Missing Google token"}), 400

    if GOOGLE_CLIENT_ID == 'YOUR_GOOGLE_CLIENT_ID_HERE':
        current_app.logger.error("Google Client ID is not set in environment/config")
        return jsonify({"error": "Google Sign-In is not configured on the server."}), 500

    try:
        id_info = id_token.verify_oauth2_token(
            token,
            google_requests.Request(),
            GOOGLE_CLIENT_ID
        )

        google_id = id_info['sub']
        email = id_info['email']
        full_name = id_info.get('name', 'New User')

        user = User.query.filter_by(google_id=google_id).first()

        # If found by Google ID but inactive, block
        if user and not getattr(user, "is_active", True):
            return jsonify({
                "error": "Your account has been deactivated. Please contact support."
            }), 403

        if not user:
            user = User.query.filter_by(email=email).first()
            if user:
                if not getattr(user, "is_active", True):
                    return jsonify({
                        "error": "Your account has been deactivated. Please contact support."
                    }), 403
                user.google_id = google_id
            else:
                user = User(
                    full_name=full_name,
                    email=email,
                    google_id=google_id,
                    role='customer',
                    customer_code=generate_customer_code(),
                    is_admin=False,
                    is_active=True,
                    password=None
                )
                db.session.add(user)

        user.last_login = datetime.utcnow()
        db.session.commit()

        access_token = create_access_token(
            identity=str(user.user_id),
            additional_claims={"role": user.role, "is_admin": user.is_admin}
        )

        return jsonify({
            "message": "Google login successful",
            "access_token": access_token,
            "user": {
                "id": user.user_id,
                "full_name": user.full_name,
                "email": user.email,
                "role": user.role,
                "is_admin": user.is_admin
            }
        }), 200

    except ValueError as e:
        current_app.logger.error(f"Google token verification failed: {e}")
        return jsonify({"error": "Invalid Google token"}), 401
    except Exception as e:
        db.session.rollback()
        current_app.logger.error(f"Google login error: {e}")
        return jsonify({"error": "An error occurred during Google login"}), 500


@auth_bp.route("/api/auth/forgot-password", methods=["POST"])
def forgot_password():
    data = request.get_json() or {}
    email = data.get('email', '').strip().lower()

    if not email:
        return jsonify({
            "success": False,
            "message": "Please enter a valid email address."
        }), 400

    user = User.query.filter_by(email=email).first()

    if not user:
        return jsonify({
            "success": False,
            "message": "This email is not registered in our system."
        }), 404

    # Block reset for inactive accounts
    if not getattr(user, "is_active", True):
        return jsonify({
            "success": False,
            "message": "This account has been deactivated. Please contact support."
        }), 403

    # Block reset for Google-only accounts
    if not user.password:
        return jsonify({
            "success": False,
            "message": "This account was created with Google and does not have a password to reset."
        }), 400

    expires = timedelta(minutes=30)
    additional_claims = {"purpose": "password_reset"}
    token = create_access_token(
        identity=str(user.user_id),
        additional_claims=additional_claims,
        expires_delta=expires
    )

    reset_link = f"http://localhost:3000/#/reset-password?token={token}"

    msg = Message(
        subject="Pettry Password Reset Request",
        recipients=[user.email],
        body=f"""Hello {user.full_name},
We received a request to reset your Pettry account password.
If you requested this, click the link below to set a new password (valid for 30 minutes):

{reset_link}

If you did not request this, you can ignore this email.

— Pettry Support Team
        """,
    )

    try:
        mail.send(msg)
    except Exception as e:
        current_app.logger.error(f"Error sending reset email: {e}")
        return jsonify({
            "success": False,
            "message": "Error sending reset email. Please try again later."
        }), 500

    return jsonify({
        "success": True,
        "message": "A reset link has been sent to your registered email."
    }), 200


@auth_bp.route('/api/auth/validate-reset-token', methods=['GET'])
def validate_reset_token():
    token = request.args.get('token', None)

    if not token:
        return jsonify({"valid": False, "reason": "No token provided"}), 400

    try:
        decoded = decode_token(token)
    except Exception as e:
        current_app.logger.error(f"Token decode error: {e}")
        return jsonify({"valid": False, "reason": "Invalid or expired token"}), 400

    claims = decoded.get("claims", {}) or decoded
    purpose = claims.get("purpose")

    if purpose != "password_reset":
        return jsonify({"valid": False, "reason": "Invalid token purpose"}), 400

    user_id = decoded.get("sub") or decoded.get("identity")
    current_app.logger.info(f"Valid password reset token for user_id: {user_id}")

    return jsonify({"valid": True}), 200


@auth_bp.route('/api/auth/reset-password', methods=['POST'])
def reset_password():
    data = request.get_json() or {}
    token = data.get('token')
    new_password = data.get('new_password', '').strip()

    if not token or not new_password:
        return jsonify({
            "success": False,
            "message": "Token and new password are required."
        }), 400

    if len(new_password) < 8:
        return jsonify({
            "success": False,
            "message": "Password must be at least 8 characters."
        }), 400

    try:
        decoded = decode_token(token)
    except Exception:
        return jsonify({
            "success": False,
            "message": "Invalid or expired token."
        }), 400

    claims = decoded.get("claims", {}) or decoded
    purpose = claims.get("purpose")

    if purpose != "password_reset":
        return jsonify({
            "success": False,
            "message": "Invalid token purpose."
        }), 400

    user_id = decoded.get("sub") or decoded.get("identity")
    if not user_id:
        return jsonify({
            "success": False,
            "message": "Invalid token payload."
        }), 400

    user = User.query.get(user_id)
    if not user:
        return jsonify({
            "success": False,
            "message": "User not found."
        }), 400

    try:
        user.set_password(new_password)
        db.session.commit()
    except Exception as e:
        db.session.rollback()
        current_app.logger.error(f"Error updating password: {e}")
        return jsonify({
            "success": False,
            "message": "Server error while updating password."
        }), 500

    try:
        msg = Message(
            subject="Your Pettry password was reset successfully",
            recipients=[user.email],
            body=f"""Hello {user.full_name},
            Your Pettry account password was successfully changed.
            If you did not perform this action, please contact support immediately.
            — Pettry Support Team
            """,
        )
        mail.send(msg)
    except Exception as e:
        current_app.logger.warning(f"Failed to send password reset confirmation: {e}")

    return jsonify({
        "success": True,
        "message": "Password updated successfully."
    }), 200
