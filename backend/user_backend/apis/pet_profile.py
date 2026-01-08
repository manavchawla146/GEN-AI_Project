from flask import Blueprint, request, jsonify, current_app
from flask_jwt_extended import jwt_required, get_jwt_identity
from models import db, PetProfile, User
from datetime import datetime
import time
import os
import glob
from werkzeug.utils import secure_filename

pet_bp = Blueprint("pet_bp", __name__)

ALLOWED_EXTENSIONS = {"png", "jpg", "jpeg", "gif"}


def allowed_file(filename):
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS


def get_upload_folder():
    return current_app.config.get("USER_UPLOAD_FOLDER") or os.path.join(current_app.root_path, "static", "uploads")


def delete_old_pet_images(user_id, pet_id):
    upload_folder = get_upload_folder()
    print(f"Upload folder is: {upload_folder}")
    base_filename = f"user_{user_id}_pet_{pet_id}"
    pattern = os.path.join(upload_folder, f"{base_filename}*.*")
    print(f"Deleting files matching: {pattern}")
    for old_file in glob.glob(pattern):
        try:
            os.remove(old_file)
            print(f"Deleted old pet image: {old_file}")
        except Exception as e:
            print(f"Error deleting old pet image {old_file}: {e}")


@pet_bp.route("/api/users/<int:user_id>/pets", methods=["POST"])
@jwt_required()
def create_pet_profile(user_id):
    current_user_id = int(get_jwt_identity())
    if current_user_id != user_id:
        return jsonify({"error": "Unauthorized"}), 403

    user = User.query.get(user_id)
    if not user:
        return jsonify({"error": "User not found"}), 404

    data = request.get_json()
    if not data or not data.get("name") or not data.get("pet_type"):
        return jsonify({"error": "Required fields 'name' and 'pet_type' missing"}), 400

    try:
        pet = PetProfile(
            user_id=user_id,
            name=data["name"].strip(),
            pet_type=data["pet_type"].strip(),
            breed=data.get("breed", "").strip() or None,
            gender=data.get("gender", "").strip() or None,
            notes=data.get("notes", "").strip() or None,
            medical_conditions=data.get("medical_conditions", "").strip() or None,
            dietary_restrictions=data.get("dietary_restrictions", "").strip() or None,
            date_of_birth=datetime.strptime(data["date_of_birth"], "%Y-%m-%d") if data.get("date_of_birth") else None,
            weight=float(data["weight"]) if data.get("weight") else None,
        )
        db.session.add(pet)
        db.session.commit()

        return jsonify({
            "pet_id": pet.pet_id,
            "user_id": pet.user_id,
            "name": pet.name,
            "pet_type": pet.pet_type,
            "breed": pet.breed,
            "gender": pet.gender,
            "weight": pet.weight,
            "date_of_birth": pet.date_of_birth.strftime("%Y-%m-%d") if pet.date_of_birth else None,
            "image_url": pet.image_url,
            "medical_conditions": pet.medical_conditions,
            "dietary_restrictions": pet.dietary_restrictions,
            "notes": pet.notes,
        }), 201
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 500


@pet_bp.route("/api/users/<int:user_id>/pets/<int:pet_id>", methods=["GET"])
@jwt_required()
def get_pet(user_id, pet_id):
    current_user_id = int(get_jwt_identity())
    if current_user_id != user_id:
        return jsonify({"error": "Unauthorized"}), 403

    pet = PetProfile.query.filter_by(user_id=user_id, pet_id=pet_id).first()
    if not pet:
        return jsonify({"error": "Pet not found"}), 404

    return jsonify({
        "pet_id": pet.pet_id,
        "user_id": pet.user_id,
        "name": pet.name,
        "pet_type": pet.pet_type,
        "breed": pet.breed,
        "gender": pet.gender,
        "weight": pet.weight,
        "date_of_birth": pet.date_of_birth.strftime("%Y-%m-%d") if pet.date_of_birth else None,
        "image_url": pet.image_url,
        "medical_conditions": pet.medical_conditions,
        "dietary_restrictions": pet.dietary_restrictions,
        "notes": pet.notes,
    })


@pet_bp.route("/api/users/<int:user_id>/pets", methods=["GET"])
@jwt_required()
def list_pets(user_id):
    current_user_id = int(get_jwt_identity())
    if current_user_id != user_id:
        return jsonify({"error": "Unauthorized"}), 403

    pets = PetProfile.query.filter_by(user_id=user_id).all()
    pets_list = []
    for p in pets:
        pets_list.append({
            "pet_id": p.pet_id,
            "user_id": p.user_id,
            "name": p.name,
            "pet_type": p.pet_type,
            "breed": p.breed,
            "gender": p.gender,
            "weight": p.weight,
            "date_of_birth": p.date_of_birth.strftime("%Y-%m-%d") if p.date_of_birth else None,
            "image_url": p.image_url,
            "medical_conditions": p.medical_conditions,
            "dietary_restrictions": p.dietary_restrictions,
            "notes": p.notes,
        })

    return jsonify({"pets": pets_list})


@pet_bp.route("/api/users/<int:user_id>/pets/<int:pet_id>", methods=["PUT"])
@jwt_required()
def update_pet(user_id, pet_id):
    current_user_id = int(get_jwt_identity())
    if current_user_id != user_id:
        return jsonify({"error": "Unauthorized"}), 403

    pet = PetProfile.query.filter_by(user_id=user_id, pet_id=pet_id).first()
    if not pet:
        return jsonify({"error": "Pet not found"}), 404

    if request.is_json:
        data = request.get_json()
    else:
        data = request.form

    if not data and "file" not in request.files:
        return jsonify({"error": "Missing payload"}), 400

    try:
        for field in ["name", "pet_type", "breed", "gender", "notes", "medical_conditions", "dietary_restrictions"]:
            if field in data:
                val = data[field]
                if isinstance(val, str):
                    val = val.strip()
                setattr(pet, field, val or None)

        if "date_of_birth" in data:
            dob = data["date_of_birth"]
            pet.date_of_birth = datetime.strptime(dob, "%Y-%m-%d") if dob else None

        if "weight" in data:
            pet.weight = float(data["weight"]) if data["weight"] else None

        if "file" in request.files:
            file = request.files["file"]
            if file.filename == "":
                return jsonify({"error": "No selected file"}), 400
            if file and allowed_file(file.filename):
                ext = file.filename.rsplit(".", 1)[1].lower()
                base_filename = f"user_{user_id}_pet_{pet_id}"
                filename = secure_filename(f"{base_filename}.{ext}")

                upload_folder = get_upload_folder()
                os.makedirs(upload_folder, exist_ok=True)

                delete_old_pet_images(user_id, pet_id)

                file_path = os.path.join(upload_folder, filename)
                file.save(file_path)

                pet.image_url = f"/static/uploads/{filename}"
            else:
                return jsonify({"error": "Invalid file type"}), 400

        db.session.commit()

        return jsonify({
            "message": "Pet profile updated successfully",
            "pet": {
                "pet_id": pet.pet_id,
                "user_id": pet.user_id,
                "name": pet.name,
                "pet_type": pet.pet_type,
                "breed": pet.breed,
                "gender": pet.gender,
                "weight": pet.weight,
                "date_of_birth": pet.date_of_birth.strftime("%Y-%m-%d") if pet.date_of_birth else None,
                "image_url": pet.image_url,
                "medical_conditions": pet.medical_conditions,
                "dietary_restrictions": pet.dietary_restrictions,
                "notes": pet.notes,
            }
        })
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 500


@pet_bp.route("/api/users/<int:user_id>/pets/<int:pet_id>", methods=["DELETE"])
@jwt_required()
def delete_pet(user_id, pet_id):
    current_user_id = int(get_jwt_identity())
    if current_user_id != user_id:
        return jsonify({"error": "Unauthorized"}), 403

    pet = PetProfile.query.filter_by(user_id=user_id, pet_id=pet_id).first()
    if not pet:
        return jsonify({"error": "Pet not found"}), 404

    if pet.image_url:
        delete_old_pet_images(user_id, pet_id)

    db.session.delete(pet)
    db.session.commit()
    return jsonify({"message": "Pet deleted successfully"})


@pet_bp.route("/api/users/<int:user_id>/pets/<int:pet_id>/image", methods=["POST"])
@jwt_required()
def upload_pet_image(user_id, pet_id):
    current_user_id = int(get_jwt_identity())
    if current_user_id != user_id:
        return jsonify({"error": "Unauthorized"}), 403

    pet = PetProfile.query.filter_by(user_id=user_id, pet_id=pet_id).first()
    if not pet:
        return jsonify({"error": "Pet not found"}), 404

    if "file" not in request.files:
        return jsonify({"error": "No file part in request"}), 400

    file = request.files["file"]
    if file.filename == "":
        return jsonify({"error": "No selected file"}), 400

    if file and allowed_file(file.filename):
        ext = file.filename.rsplit(".", 1)[1].lower()
        base_filename = f"user_{user_id}_pet_{pet_id}"
        timestamp = int(time.time())
        filename = secure_filename(f"{base_filename}_{timestamp}.{ext}")

        upload_folder = get_upload_folder()
        os.makedirs(upload_folder, exist_ok=True)

        delete_old_pet_images(user_id, pet_id)

        file_path = os.path.join(upload_folder, filename)
        file.save(file_path)

        pet.image_url = f"/static/uploads/{filename}?t={timestamp}"
        db.session.commit()

        return jsonify({
            "message": "Pet image uploaded successfully",
            "image_url": pet.image_url
        })

    return jsonify({"error": "Invalid file type"}), 400


@pet_bp.route("/api/user/pets", methods=["GET"])
@jwt_required(optional=True)
def get_current_user_pets():
    """
    Compatibility endpoint used by the frontend.
    - If authenticated, returns {"items": [ ...pet objects... ]}.
    - If not authenticated, returns {"items": []} with 200.
    """
    identity = get_jwt_identity()
    if not identity:
        return jsonify({"items": []}), 200

    try:
        user_id = int(identity)
    except Exception:

        return jsonify({"items": []}), 200

    pets = PetProfile.query.filter_by(user_id=user_id).order_by(PetProfile.created_at.desc()).all()
    items = []
    for p in pets:
        items.append({
            "pet_id": p.pet_id,
            "user_id": p.user_id,
            "name": p.name,
            "pet_type": p.pet_type,
            "breed": p.breed,
            "gender": p.gender,
            "weight": p.weight,
            "date_of_birth": p.date_of_birth.strftime("%Y-%m-%d") if p.date_of_birth else None,
            "image_url": p.image_url,
            "medical_conditions": p.medical_conditions,
            "dietary_restrictions": p.dietary_restrictions,
            "notes": p.notes,
            "created_at": p.created_at.isoformat() if p.created_at else None,
        })
    return jsonify({"items": items}), 200
