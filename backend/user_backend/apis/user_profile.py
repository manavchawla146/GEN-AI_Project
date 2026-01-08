import os
import re
import glob
from flask import Blueprint, request, jsonify, current_app
from flask_jwt_extended import jwt_required, get_jwt_identity
from werkzeug.utils import secure_filename
from models import db, User

user_profile_bp = Blueprint("user_profile_bp", __name__)

ALLOWED_EXTENSIONS = {"png", "jpg", "jpeg", "gif"}


def allowed_file(filename):
    """Check if file has allowed extension."""
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS


def is_valid_string(value, max_length=255):
    """Ensure input is a valid non-numeric string."""
    if not isinstance(value, str):
        return False
    if not value.strip():
        return False
    if len(value.strip()) > max_length:
        return False
    if re.fullmatch(r"\d+", value.strip()):
        return False
    return True

@user_profile_bp.route("/api/user/profile", methods=["GET"])
@jwt_required()
def get_profile():
    user_id = get_jwt_identity()
    user = User.query.get(user_id)
    if not user:
        return jsonify({"error": "User not found"}), 404

    return jsonify({
        "user_id": user.user_id,
        "customer_code": user.customer_code,
        "full_name": user.full_name,
        "email": user.email,
        "phone": user.phone,
        "pincode": user.pincode,
        "gender": user.gender,
        "city": user.city,
        "state": user.state,
        "country": user.country,
        "role": user.role,
        "is_admin": user.is_admin,
        "is_active": user.is_active,
        "date_joined": user.date_joined.isoformat() if user.date_joined else None,
        "last_login": user.last_login.isoformat() if user.last_login else None,
        "profile_image": user.profile_image
    }), 200

@user_profile_bp.route("/api/user/profile", methods=["PUT"])
@jwt_required()
def update_profile():
    user_id = get_jwt_identity()
    user = User.query.get(user_id)
    if not user:
        return jsonify({"error": "User not found"}), 404

    data = request.get_json() or {}

    if "full_name" in data and is_valid_string(data["full_name"], 255):
        user.full_name = data["full_name"].strip()

    if "phone" in data:
        phone = str(data["phone"]).strip()
        if re.fullmatch(r"^\+?\d{7,15}$", phone):
            user.phone = phone

    if "pincode" in data:
        pincode = str(data["pincode"]).strip()
        if re.fullmatch(r"^\d{4,10}$", pincode):
            user.pincode = pincode

    if "gender" in data and is_valid_string(data["gender"], 50):
        user.gender = data["gender"].strip()

    if "city" in data and is_valid_string(data["city"], 100):
        user.city = data["city"].strip()

    if "state" in data and is_valid_string(data["state"], 100):
        user.state = data["state"].strip()

    if "country" in data and is_valid_string(data["country"], 100):
        user.country = data["country"].strip()

    db.session.commit()

    return jsonify({
        "message": "Profile updated successfully!",
        "updated_profile": {
            "user_id": user.user_id,
            "full_name": user.full_name,
            "email": user.email,
            "phone": user.phone,
            "pincode": user.pincode,
            "gender": user.gender,
            "city": user.city,
            "state": user.state,
            "country": user.country,
            "profile_image": user.profile_image
        }
    }), 200

@user_profile_bp.route("/api/user/profile/image", methods=["POST"])
@jwt_required()
def upload_profile_image():
    user_id = get_jwt_identity()
    user = User.query.get(user_id)
    if not user:
        return jsonify({"error": "User not found"}), 404

    if "file" not in request.files:
        return jsonify({"error": "No file part in request"}), 400

    file = request.files["file"]
    if file.filename == "":
        return jsonify({"error": "No selected file"}), 400

    if file and allowed_file(file.filename):
        ext = file.filename.rsplit(".", 1)[1].lower()
        base_filename = f"cpfp_{user.user_id}"
        filename = f"{base_filename}.{ext}"
        filename = secure_filename(filename)

        upload_folder = os.path.join(current_app.root_path, "user_backend", "static", "uploads")
        os.makedirs(upload_folder, exist_ok=True)

        try:
            pattern = os.path.join(upload_folder, f"{base_filename}.*")
            for old_file in glob.glob(pattern):
                try:
                    os.remove(old_file)
                    print(f"🗑️ Deleted old image: {old_file}")
                except Exception as e:
                    print(f"⚠️ Could not delete old image {old_file}: {e}")
        except Exception as e:
            print(f"Error while cleaning old files: {e}")

        file_path = os.path.join(upload_folder, filename)
        try:
            file.save(file_path)
            print(f"Saved image at: {file_path}")
        except Exception as e:
            print(f"Error saving file: {e}")
            return jsonify({"error": "Failed to save file"}), 500

        user.profile_image = f"/static/uploads/{filename}"
        db.session.commit()

        return jsonify({
            "message": "Profile image uploaded successfully!",
            "profile_image_url": user.profile_image
        }), 200

    return jsonify({"error": "Invalid file type"}), 400
