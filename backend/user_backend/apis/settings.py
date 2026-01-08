from flask import Blueprint, jsonify, current_app
from models import db
import json

settings_bp = Blueprint("settings_bp", __name__, url_prefix="/api")

def _get_setting_model():
    try:
        from models import Settings as SettingsModel
        return SettingsModel
    except Exception:
        try:
            from models import AppSetting as SettingsModel
            return SettingsModel
        except Exception:
            return None

@settings_bp.route("/settings", methods=["GET"])
def get_settings():
    """
    Returns JSON:
    {
      "payment_modes": ["card","upi","cod"],
      "delivery_charges": {"normal": 49},
      "exempted_pincodes": ["100101", ...]
    }
    """
    SettingsModel = _get_setting_model()
    DEFAULT_SHIPPING_NORMAL = 49

    result = {
        "payment_modes": [],
        "delivery_charges": {"normal": DEFAULT_SHIPPING_NORMAL},
        "exempted_pincodes": []
    }

    if not SettingsModel:
        return jsonify(result), 200

    try:
        rows = db.session.query(SettingsModel).all()
        for r in rows:
            raw_key = getattr(r, "setting_key", None) or getattr(r, "setting_name", None) or getattr(r, "key", None)
            raw_val = getattr(r, "setting_value", None) or getattr(r, "value", None)

            if raw_key is None:
                continue

            key = str(raw_key).strip().lower()

            parsed = None
            if raw_val is None:
                parsed = None
            elif isinstance(raw_val, (dict, list, int, float, bool)):
                parsed = raw_val
            else:
                try:
                    parsed = json.loads(raw_val)
                except Exception:
                    parsed = str(raw_val).strip()

            if key in ("payment_modes", "payment_mode", "payment_methods", "payment-methods"):
                modes = []
                if isinstance(parsed, list):
                    modes = parsed
                elif isinstance(parsed, str) and parsed:
                    modes = [p.strip() for p in parsed.split(",") if p.strip()]
                elif parsed is not None:
                    modes = [parsed]
                normalized = []
                for m in modes:
                    try:
                        mm = str(m).strip().lower()
                        if mm:
                            if mm in ("cards", "card", "cc"):
                                normalized.append("card")
                            elif mm in ("upi", "u"):
                                normalized.append("upi")
                            elif mm in ("cod", "cash_on_delivery", "cash-on-delivery", "cash on delivery"):
                                normalized.append("cod")
                            else:
                                normalized.append(mm)
                    except Exception:
                        continue
                seen = set()
                final_modes = []
                for nm in normalized:
                    if nm not in seen:
                        seen.add(nm)
                        final_modes.append(nm)
                if final_modes:
                    result["payment_modes"] = final_modes

            elif key in ("delivery_charges", "delivery_charge", "shipping_charges", "shipping"):
                if isinstance(parsed, dict):
                    normalized = {}
                    for k, v in parsed.items():
                        try:
                            normalized[k] = float(v) if v is not None else None
                        except Exception:
                            normalized[k] = v
                    if normalized:
                        result["delivery_charges"] = normalized
                else:
                    try:
                        if isinstance(parsed, (int, float)):
                            result["delivery_charges"] = {"normal": float(parsed)}
                        elif isinstance(parsed, str) and parsed.strip() != "":
                            result["delivery_charges"] = {"normal": float(parsed.strip())}
                    except Exception:
                        current_app.logger.debug("delivery_charges value not numeric/dict: %r", parsed)

            elif key in ("exempted_pincodes", "exempt_pincodes", "exempted_areas", "exempted_pins"):
                pins = []
                if isinstance(parsed, list):
                    pins = parsed
                elif isinstance(parsed, str) and parsed:
                    pins = [p.strip() for p in parsed.split(",") if p.strip()]
                elif parsed is not None:
                    pins = [parsed]
                pins_norm = []
                for p in pins:
                    try:
                        s = str(p).strip()
                        if s:
                            pins_norm.append(s)
                    except Exception:
                        continue
                if pins_norm:
                    seen = set()
                    final_pins = []
                    for pp in pins_norm:
                        if pp not in seen:
                            seen.add(pp)
                            final_pins.append(pp)
                    result["exempted_pincodes"] = final_pins

    except Exception as e:
        current_app.logger.exception("Failed to read settings: %s", e)

    try:
        dc = result.get("delivery_charges") or {}
        if isinstance(dc, dict):
            normal = dc.get("normal")
            if normal is None:
                found = None
                for v in dc.values():
                    try:
                        found = float(v)
                        break
                    except Exception:
                        continue
                result["delivery_charges"]["normal"] = found if found is not None else DEFAULT_SHIPPING_NORMAL
            else:
                try:
                    result["delivery_charges"]["normal"] = float(normal)
                except Exception:
                    result["delivery_charges"]["normal"] = DEFAULT_SHIPPING_NORMAL
        else:
            result["delivery_charges"] = {"normal": DEFAULT_SHIPPING_NORMAL}
    except Exception:
        result["delivery_charges"] = {"normal": DEFAULT_SHIPPING_NORMAL}

    if not isinstance(result.get("payment_modes"), list):
        result["payment_modes"] = []
    else:
        result["payment_modes"] = [str(x).strip().lower() for x in result["payment_modes"] if x is not None]

    if not isinstance(result.get("exempted_pincodes"), list):
        result["exempted_pincodes"] = []

    return jsonify(result), 200
