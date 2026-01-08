"""
seed.py — seed products into the DB (45 products)

- clears Product table
- inserts full product list
- if a product contains vet tags, remove deal/offer tags from it (implemented in cleanse_tags)
- tags formatted to work with HomePage.parseTags / isDealProduct / isVetProduct
- capitalizes Category & Pet Type values for category_name/pet_type normalization
- uses only columns that exist on Product model

Usage:
    cd backend
    source venv/bin/activate
    python seed.py
"""
from datetime import datetime, timezone
import re
import sys

# try to import app factory or app
try:
    from app import create_app
except Exception:
    try:
        # fallback: some projects export `app` itself
        from app import app as create_app  # type: ignore
    except Exception as e:
        print("Failed to import create_app or app from app.py:", e)
        sys.exit(1)

try:
    from models import db, Product
    try:
        from models import Category
    except Exception:
        Category = None
except Exception as e:
    print("Error importing models:", e)
    sys.exit(1)


# ---------------- helpers ----------------
VET_TOKENS = [
    "vet", "veterin", "veterinary", "veterinarian",
    "vetrecommended", "vet-recommended", "recommended-by-vet",
    "vet-choice", "vetchoice", "veterinary-recommended", "recommendedbyvet",
    "veterinaryrecommended"
]

DEAL_TOKENS = [
    "deal", "offer", "sale", "discount", "bestdeal", "best-deal", "bestoffer", "best-offer",
    "clearance", "off", "%", "20% off", "20%", "10%", "30%", "40%", "50%", "coupon", "save"
]


def normalize_tag_string(tag_field):
    """Normalize tag field (CSV string or list) into list of cleaned lowercase tags."""
    if tag_field is None:
        return []
    if isinstance(tag_field, (list, tuple)):
        out = []
        for t in tag_field:
            if t is None:
                continue
            s = str(t).strip().lower()
            if s:
                out.append(s)
        return out
    s = str(tag_field).strip()
    # try JSON array like string
    if s.startswith("[") and s.endswith("]"):
        try:
            import json
            parsed = json.loads(s)
            if isinstance(parsed, (list, tuple)):
                return [str(x).strip().lower() for x in parsed if x and str(x).strip()]
        except Exception:
            pass
    parts = re.split(r"[,\;]+", s)
    return [p.strip().lower() for p in parts if p and p.strip()]


def contains_vet_tag(tags_list):
    """Return True if any tag in tags_list is vet-like (substring match)."""
    for t in tags_list or []:
        if not t:
            continue
        lower = t.lower()
        for vt in VET_TOKENS:
            if vt in lower:
                return True
    return False


def is_deal_tag_candidate(tag):
    """Return True if tag looks like a deal/discount/offer tag (substring or percent-pattern match)."""
    if not tag:
        return False
    lower = tag.lower()
    for dt in DEAL_TOKENS:
        if dt in lower:
            return True
    # patterns like "20% off", "20 percent"
    if re.search(r"\b\d+\s*%(\s*off)?\b", lower) or re.search(r"\b\d+\s*percent\b", lower):
        return True
    return False


def cleanse_tags(tags_field):
    """
    Normalize tags and, if vet tags are present, remove deal-like tags.
    Returns a comma-joined string (no duplicates) ready for storing in DB.
    """
    tags = normalize_tag_string(tags_field)
    if not tags:
        return ""
    seen = set()
    normalized = []
    for t in tags:
        key = re.sub(r"\s+", " ", str(t).strip().lower())
        if key and key not in seen:
            seen.add(key)
            normalized.append(key)

    # if any vet-like tag is present, drop deal-like tokens
    if contains_vet_tag(normalized):
        filtered = [t for t in normalized if not is_deal_tag_candidate(t)]
    else:
        filtered = normalized

    final = []
    for t in filtered:
        t2 = re.sub(r"\s+", " ", t).strip()
        if t2:
            final.append(t2)
    return ",".join(final)


def fix_category(name):
    if not name:
        return "General"
    # normalize to the allowed categories: Food, Toys, Accessories, Health, Grooming, Bed
    name_lower = str(name).strip().lower()
    if "food" in name_lower:
        return "Food"
    if "toy" in name_lower:
        return "Toys"
    if "access" in name_lower or "accessories" in name_lower:
        return "Accessories"
    if "health" in name_lower or "medicine" in name_lower:
        return "Health"
    if "groom" in name_lower:
        return "Grooming"
    if "bed" in name_lower:
        return "Bed"
    return str(name).strip().capitalize()


def fix_pet_type(p):
    if not p:
        return "Others"
    return str(p).strip().capitalize()


# ---------------- products list (45 items) ----------------
# We include: 5 Dog, 5 Cat, 5 Bird, 5 Fish, 10 Rabbit, 5 Hamster, 10 Others = 45
# At least 5 deal-only products and 5 vet-only products across distinct pet types.
products_data = [
    # --- Dog (5) ---
    {
        "name": "CanineCare Adult Lamb & Rice",
        "sku": "DOG-001",
        "description": "Complete nutrition for adult dogs with lamb & rice for sensitive stomachs.",
        "short_description": "Adult lamb & rice dry food",
        "price": 1499,
        "stock": 70,
        "category": "Food",
        "pet_type": "Dog",
        "tags": "lamb,adult,sensitive,grain-friendly"
    },
    # dog deal-only (one of required deal items) - only deal tags
    {
        "name": "PlayBall Durable Fetch Ball (Large) - Deal",
        "sku": "DOG-002",
        "description": "Extra-durable fetch ball for large dogs. Special deal price.",
        "short_description": "Durable fetch ball - deal",
        "price": 299,
        "stock": 200,
        "category": "Toys",
        "pet_type": "Dog",
        "tags": "deal,offer,20% off"
    },
    {
        "name": "VetFlex Joint Support Chews - Dogs (60ct)",
        "sku": "DOG-003",
        "description": "Veterinary joint supplement to support mobility in adult dogs.",
        "short_description": "Veterinary joint supplement",
        "price": 1299,
        "stock": 80,
        "category": "Health",
        "pet_type": "Dog",
        "tags": "vet-recommended,veterinary"
    },
    {
        "name": "PawComfort Orthopedic Memory Foam Dog Bed - Medium",
        "sku": "DOG-004",
        "description": "Memory foam bed with removable washable cover for joint support.",
        "short_description": "Orthopedic dog bed",
        "price": 3999,
        "stock": 30,
        "category": "Bed",
        "pet_type": "Dog",
        "tags": "orthopedic,memory-foam,washable-cover,comfortable"
    },
    {
        "name": "RuffLead No-Pull Harness - Medium",
        "sku": "DOG-005",
        "description": "Front-clip no-pull harness with padded straps and easy-adjust buckles.",
        "short_description": "No-pull harness",
        "price": 999,
        "stock": 110,
        "category": "Accessories",
        "pet_type": "Dog",
        "tags": "no-pull,front-clip,adjustable,medium"
    },

    # --- Cat (5) ---
    {
        "name": "FelineFit Indoor Adult Salmon",
        "sku": "CAT-001",
        "description": "Formulated for indoor adult cats to control hairballs and weight.",
        "short_description": "Indoor adult salmon dry food",
        "price": 1199,
        "stock": 60,
        "category": "Food",
        "pet_type": "Cat",
        "tags": "indoor,salmon,anti-hairball,low-calorie"
    },
    # cat vet-only (one vet-only required)
    {
        "name": "FelineClinic Renal Support Diet",
        "sku": "CAT-002",
        "description": "Veterinary renal support diet for cats with kidney issues (prescription).",
        "short_description": "Veterinary renal diet",
        "price": 2899,
        "stock": 40,
        "category": "Health",
        "pet_type": "Cat",
        "tags": "vet-recommended,veterinary"
    },
    {
        "name": "ScratchMate Corrugated Cat Scratcher",
        "sku": "CAT-003",
        "description": "Durable corrugated scratcher with replaceable pads.",
        "short_description": "Corrugated scratcher",
        "price": 799,
        "stock": 90,
        "category": "Accessories",
        "pet_type": "Cat",
        "tags": "scratcher,replaceable-pads,eco-friendly"
    },
    # cat deal-only (one deal item)
    {
        "name": "WhiskerTreat Salmon Pouch Bundle - Offer",
        "sku": "CAT-004",
        "description": "Value bundle of salmon wet food pouches. Limited offer.",
        "short_description": "Salmon wet pouch bundle - offer",
        "price": 499,
        "stock": 180,
        "category": "Food",
        "pet_type": "Cat",
        "tags": "offer,deal,20% off"
    },
    {
        "name": "TurboFeeder Automatic Cat Feeder",
        "sku": "CAT-005",
        "description": "Programmable feeder with portion control for busy pet parents.",
        "short_description": "Automatic cat feeder",
        "price": 2499,
        "stock": 25,
        "category": "Accessories",
        "pet_type": "Cat",
        "tags": "automatic,programmable,portion-control"
    },

    # --- Bird (5) ---
    {
        "name": "ParrotPrime Fortified Pellets 1kg",
        "sku": "BIRD-001",
        "description": "Complete pelleted diet for parrots with added vitamins and minerals.",
        "short_description": "Parrot fortified pellets",
        "price": 1299,
        "stock": 80,
        "category": "Food",
        "pet_type": "Bird",
        "tags": "pellets,vitamin-enriched,complete-diet"
    },
    # bird deal-only (one deal item)
    {
        "name": "AviaryFun Chew Toy Pack - Best Deal",
        "sku": "BIRD-002",
        "description": "Colorful chew toy pack to keep birds engaged. Best deal pricing.",
        "short_description": "Bird chew toy pack - best deal",
        "price": 399,
        "stock": 160,
        "category": "Toys",
        "pet_type": "Bird",
        "tags": "best-deal,deal,offer"
    },
    {
        "name": "AvianCare Clinical Seed Blend 1kg",
        "sku": "BIRD-003",
        "description": "Veterinary-formulated seed blend to support avian gut & immune health.",
        "short_description": "Vet bird seed blend",
        "price": 899,
        "stock": 70,
        "category": "Food",
        "pet_type": "Bird",
        "tags": "vet-recommended,veterinary"
    },
    {
        "name": "PerchPro Natural Wood Parrot Perch",
        "sku": "BIRD-004",
        "description": "Natural wood perch supporting foot health and beak wear.",
        "short_description": "Natural wood perch",
        "price": 349,
        "stock": 120,
        "category": "Accessories",
        "pet_type": "Bird",
        "tags": "perch,wood,natural,beak-health"
    },
    {
        "name": "WingBeat Interactive Foraging Toy",
        "sku": "BIRD-005",
        "description": "Enrichment toy designed to encourage natural foraging behavior.",
        "short_description": "Foraging toy",
        "price": 499,
        "stock": 95,
        "category": "Toys",
        "pet_type": "Bird",
        "tags": "foraging,enrichment,interactive"
    },

    # --- Fish (5) ---
    {
        "name": "TetraColor Tropical Flakes 250g",
        "sku": "FISH-001",
        "description": "Color-enhancing flakes for tropical community fish.",
        "short_description": "Color-enhancing flakes",
        "price": 349,
        "stock": 200,
        "category": "Food",
        "pet_type": "Fish",
        "tags": "color-enhancing,flakes,tropical"
    },
    # fish vet-only (one vet-only required)
    {
        "name": "AquaGuard Parasitic Treatment (Freshwater)",
        "sku": "FISH-002",
        "description": "Veterinary antiparasitic treatment for common freshwater parasites.",
        "short_description": "Vet parasitic treatment",
        "price": 699,
        "stock": 90,
        "category": "Health",
        "pet_type": "Fish",
        "tags": "vet-recommended,veterinary"
    },
    {
        "name": "SmartFeed Automatic Fish Feeder",
        "sku": "FISH-003",
        "description": "Battery-powered programmable feeder for aquariums.",
        "short_description": "Automatic fish feeder",
        "price": 1799,
        "stock": 55,
        "category": "Accessories",
        "pet_type": "Fish",
        "tags": "automatic,programmable,electronic"
    },
    # fish deal-only (one deal item)
    {
        "name": "NanoTank Startup Kit - Offer",
        "sku": "FISH-004",
        "description": "Starter kit for nano tanks with filter and light. Limited time offer.",
        "short_description": "Nano tank starter kit - offer",
        "price": 2599,
        "stock": 40,
        "category": "Accessories",
        "pet_type": "Fish",
        "tags": "offer,deal,20% off"
    },
    {
        "name": "OmegaOne Freeze-Dried Shrimp Treats 85g",
        "sku": "FISH-005",
        "description": "Freeze-dried treats suitable for shrimp and fish species.",
        "short_description": "Freeze-dried shrimp treats",
        "price": 549,
        "stock": 140,
        "category": "Food",
        "pet_type": "Fish",
        "tags": "freeze-dried,shrimp,high-protein"
    },

    # --- Rabbit (10) ---
    {
        "name": "RabbitWell Timothy Hay 2kg",
        "sku": "RAB-001",
        "description": "Premium timothy hay for digestive and dental health.",
        "short_description": "Timothy hay",
        "price": 499,
        "stock": 120,
        "category": "Food",
        "pet_type": "Rabbit",
        "tags": "timothy,hay,digestive-health"
    },
    {
        "name": "BunnyBite Rabbit Pellets 2kg",
        "sku": "RAB-002",
        "description": "Complete pellet diet for adult rabbits with balanced fiber.",
        "short_description": "Rabbit pellets",
        "price": 599,
        "stock": 90,
        "category": "Food",
        "pet_type": "Rabbit",
        "tags": "pellets,balanced-fiber,adult"
    },
    # rabbit vet-only (one vet-only required for non-cat/dog)
    {
        "name": "RabbitFirst Wound Spray 75ml",
        "sku": "RAB-003",
        "description": "Topical antiseptic and healing spray formulated for rabbits and small mammals.",
        "short_description": "Rabbit antiseptic spray",
        "price": 459,
        "stock": 60,
        "category": "Health",
        "pet_type": "Rabbit",
        "tags": "vet-recommended,veterinary"
    },
    {
        "name": "HopNHide Insulated Rabbit Igloo",
        "sku": "RAB-004",
        "description": "Warm cozy igloo hideout designed for small mammals.",
        "short_description": "Insulated rabbit hideout",
        "price": 899,
        "stock": 40,
        "category": "Bed",
        "pet_type": "Rabbit",
        "tags": "hideout,insulated,cozy"
    },
    # rabbit best-deal (one deal item)
    {
        "name": "CageComfort Starter Bundle - Best Deal",
        "sku": "RAB-005",
        "description": "Starter bundle with water bottle, hay rack, and small pellet sample. Best deal.",
        "short_description": "Starter bundle - best deal",
        "price": 1299,
        "stock": 50,
        "category": "Accessories",
        "pet_type": "Rabbit",
        "tags": "best-deal,deal,offer"
    },
    {
        "name": "NipNibbles Rabbit Treats 200g",
        "sku": "RAB-006",
        "description": "Healthy apple & carrot bites for rabbits.",
        "short_description": "Apple & carrot treats",
        "price": 249,
        "stock": 150,
        "category": "Food",
        "pet_type": "Rabbit",
        "tags": "treats,apple,carrot,low-sugar"
    },
    {
        "name": "BunnyBrush Grooming Glove",
        "sku": "RAB-007",
        "description": "Soft grooming glove to remove loose fur gently.",
        "short_description": "Grooming glove",
        "price": 399,
        "stock": 95,
        "category": "Grooming",
        "pet_type": "Rabbit",
        "tags": "grooming,glove,deshedding"
    },
    {
        "name": "HayRack Hanging Feeder",
        "sku": "RAB-008",
        "description": "Hanging feeder to keep hay clean and accessible.",
        "short_description": "Hanging hay feeder",
        "price": 349,
        "stock": 110,
        "category": "Accessories",
        "pet_type": "Rabbit",
        "tags": "hay,feeder,hanging"
    },
    {
        "name": "FluffyFeet Rabbit Boots",
        "sku": "RAB-009",
        "description": "Protective soft boots for rabbit paw care (light outdoor use).",
        "short_description": "Protective rabbit boots",
        "price": 499,
        "stock": 75,
        "category": "Accessories",
        "pet_type": "Rabbit",
        "tags": "protective,boots,soft"
    },
    {
        "name": "RabbitJoint Mobility Paste",
        "sku": "RAB-010",
        "description": "Supplement paste to support joint mobility in rabbits (non-prescription).",
        "short_description": "Joint mobility paste",
        "price": 999,
        "stock": 60,
        "category": "Health",
        "pet_type": "Rabbit",
        "tags": "joint-support,glucosamine"
    },

    # --- Hamster (5) ---
    {
        "name": "HamsterCrunch Seed Mix 500g",
        "sku": "HAM-001",
        "description": "Balanced seed mix for hamsters with dried veggies.",
        "short_description": "Hamster seed mix",
        "price": 199,
        "stock": 140,
        "category": "Food",
        "pet_type": "Hamster",
        "tags": "seed-mix,small-pet,vitamin-enriched"
    },
    {
        "name": "SilentRoller Exercise Wheel 15cm - Offer",
        "sku": "HAM-002",
        "description": "Quiet exercise wheel with safe running surface. Limited offer.",
        "short_description": "Silent exercise wheel - offer",
        "price": 599,
        "stock": 120,
        "category": "Toys",
        "pet_type": "Hamster",
        "tags": "offer,deal,20% off"
    },
    {
        "name": "HamsterHide Tunnel Tube",
        "sku": "HAM-003",
        "description": "Safe chewable hideaway tunnel for hamsters and gerbils.",
        "short_description": "Hideaway tunnel",
        "price": 179,
        "stock": 210,
        "category": "Accessories",
        "pet_type": "Hamster",
        "tags": "tunnel,chew,small-pet"
    },
    # hamster vet-only (one vet-only required across non-cat/dog)
    {
        "name": "SmallPet Probiotic Paste (Hamsters)",
        "sku": "HAM-004",
        "description": "Veterinary probiotic paste formulated for small mammals including hamsters.",
        "short_description": "Veterinary probiotic paste",
        "price": 499,
        "stock": 90,
        "category": "Health",
        "pet_type": "Hamster",
        "tags": "vet-recommended,veterinary"
    },
    {
        "name": "HamsterCozy Nesting Bed",
        "sku": "HAM-005",
        "description": "Soft nesting bed for small rodents.",
        "short_description": "Nesting bed",
        "price": 249,
        "stock": 130,
        "category": "Bed",
        "pet_type": "Hamster",
        "tags": "nesting,soft,cozy"
    },

    # --- Others (10) ---
    {
        "name": "AllPets Travel Water Bottle 500ml",
        "sku": "OTH-001",
        "description": "Portable water bottle with attached bowl for small pets and travel.",
        "short_description": "Travel water bottle",
        "price": 399,
        "stock": 160,
        "category": "Accessories",
        "pet_type": "Others",
        "tags": "travel,water,portable"
    },
    # others deal-only (one deal-only placed in Others)
    {
        "name": "SmallPet Starter Pack - Deal",
        "sku": "OTH-002",
        "description": "Starter pack for small pets containing bedding, feeder and water bottle. Deal price.",
        "short_description": "Starter pack - deal",
        "price": 799,
        "stock": 75,
        "category": "Accessories",
        "pet_type": "Others",
        "tags": "deal,offer,best-deal"
    },
    {
        "name": "ProVet Oral Dental Gel for Pets (Small Mammals)",
        "sku": "OTH-003",
        "description": "Veterinary dental gel to reduce plaque and support oral hygiene for small mammals.",
        "short_description": "Veterinary dental gel",
        "price": 649,
        "stock": 85,
        "category": "Health",
        "pet_type": "Others",
        "tags": "vet-recommended,veterinary"
    },
    {
        "name": "MultiPet Grooming Wipes - Pack of 50",
        "sku": "OTH-004",
        "description": "Gentle wipes for quick cleaning and coat refresh across species.",
        "short_description": "Grooming wipes",
        "price": 299,
        "stock": 300,
        "category": "Grooming",
        "pet_type": "Others",
        "tags": "wipes,cleaning,convenience"
    },
    {
        "name": "AllPet Comfort Carry Case",
        "sku": "OTH-005",
        "description": "Ventilated travel carrier suitable for small pets and small birds.",
        "short_description": "Travel carrier",
        "price": 1299,
        "stock": 60,
        "category": "Accessories",
        "pet_type": "Others",
        "tags": "carrier,ventilated,travel"
    },
    {
        "name": "SmallPet Vitamin Drops 50ml",
        "sku": "OTH-006",
        "description": "Liquid multivitamin supplement for a variety of small mammals and birds.",
        "short_description": "Vitamin drops",
        "price": 349,
        "stock": 110,
        "category": "Health",
        "pet_type": "Others",
        "tags": "vitamin,liquid,immunity"
    },
    {
        "name": "CozyCave Insulated Hideout",
        "sku": "OTH-007",
        "description": "Insulated hideout for small pets to sleep and feel secure.",
        "short_description": "Insulated hideout",
        "price": 899,
        "stock": 40,
        "category": "Bed",
        "pet_type": "Others",
        "tags": "hideout,bed,cozy"
    },
    {
        "name": "SmallPet Nail Trimmer",
        "sku": "OTH-008",
        "description": "Precision nail clippers with safety guard for small pets.",
        "short_description": "Nail trimmer",
        "price": 299,
        "stock": 200,
        "category": "Grooming",
        "pet_type": "Others",
        "tags": "nail,clippers,safety-guard"
    },
    {
        "name": "AllPets Squeak Plush Toy",
        "sku": "OTH-009",
        "description": "Soft plush toy with integrated squeaker for small mammals and dogs (soft).",
        "short_description": "Plush squeak toy",
        "price": 249,
        "stock": 140,
        "category": "Toys",
        "pet_type": "Others",
        "tags": "plush,squeak,soft"
    },
    {
        "name": "Emergency First Aid Kit for Pets",
        "sku": "OTH-010",
        "description": "Basic first-aid kit with antiseptic wipes, bandages and small instruments for pets.",
        "short_description": "Pet first-aid kit",
        "price": 999,
        "stock": 85,
        "category": "Health",
        "pet_type": "Others",
        "tags": "first-aid,emergency,bandages"
    }
]


# ---------------- main ----------------
def run():
    app = create_app() if callable(create_app) else create_app
    with app.app_context():
        print("🌱 Starting to seed products (45 items)...")
        now = datetime.now(timezone.utc)

        # Clear existing products
        try:
            deleted = db.session.query(Product).delete()
            db.session.commit()
            print(f"Cleared Product table (deleted {deleted} rows).")
        except Exception:
            db.session.rollback()
            print("Warning: could not clear Product table via query; attempting safer delete.")
            try:
                for obj in Product.query.all():
                    db.session.delete(obj)
                db.session.commit()
            except Exception as e:
                db.session.rollback()
                print("Failed to clear Product table:", e)
                # continue anyway

        product_columns = {c.name for c in Product.__table__.columns}
        inserted = 0

        for idx, pdata in enumerate(products_data, start=1):
            # normalize fields
            category_name = fix_category(pdata.get("category") or pdata.get("category_name"))
            pet_type = fix_pet_type(pdata.get("pet_type"))
            raw_tags = pdata.get("tags", pdata.get("tag", "") or "")
            tags_cleaned = cleanse_tags(raw_tags)

            candidate = {
                "name": pdata.get("name"),
                "sku": pdata.get("sku") or f"PRD{idx:05d}",
                "description": pdata.get("description"),
                "short_description": pdata.get("short_description"),
                "price": pdata.get("price"),
                "discount_price": pdata.get("discount_price"),
                "stock": pdata.get("stock", 0),
                "main_image_url": pdata.get("main_image_url") or pdata.get("image") or "/static/default_product.jpg",
                "weight": pdata.get("weight"),
                "dimensions": pdata.get("dimensions"),
                "tags": tags_cleaned,
                "category_name": category_name,
                "pet_type": pet_type,
                "uploader_id": pdata.get("uploader_id", 1),
                "is_active": pdata.get("is_active", True),
                "is_featured": pdata.get("is_featured", False),
                "avg_rating": pdata.get("avg_rating", 0.0),
                "review_count": pdata.get("review_count", 0),
                "ingredients": pdata.get("ingredients"),
                "features": pdata.get("features"),
                "status": pdata.get("status", "active"),
                "category_id": None,
                "created_at": now,
                "updated_at": now,
            }

            # try to resolve category_id if Category model exists
            if Category:
                try:
                    cat = Category.query.filter(Category.name.ilike(category_name)).first()
                    if cat:
                        candidate["category_id"] = getattr(cat, "id", None)
                except Exception:
                    try:
                        cat = Category.query.filter_by(name=category_name).first()
                        if cat:
                            candidate["category_id"] = getattr(cat, "id", None)
                    except Exception:
                        pass

            # keep only existing columns
            filtered = {k: v for k, v in candidate.items() if k in product_columns}

            try:
                prod = Product(**filtered)
                db.session.add(prod)
                inserted += 1
            except Exception as e:
                db.session.rollback()
                print(f"[ERROR] Skipping SKU={pdata.get('sku')} name={pdata.get('name')} — {e}")
                continue

        try:
            db.session.commit()
            print(f"✅ Seeding complete. Inserted: {inserted} products.")
        except Exception as e:
            db.session.rollback()
            print("Final commit failed:", e)


if __name__ == "__main__":
    run()
