import json
from datetime import datetime, timezone

import pytest

from backend import db as _db
from backend.models import Product


def _print_case(title, endpoint, inputs, expected):
    """Helper function to print test case details in a structured way."""
    print(title)
    print(f"API Endpoint: {endpoint}")
    print("Inputs:")
    print(json.dumps(inputs, indent=4))
    print()
    print("Expected:")
    print(json.dumps(expected, indent=4))
    print("\n" + "-" * 60)


def _seed_five_products(sku_suffix: str):
    products = [
        Product(
            name="Pedigree Adult Dog Food",
            sku=f"PEDIGREE-ADULT-001{sku_suffix}",
            description="Pedigree dog food for all breeds",
            short_description="Pedigree adult dog food",
            price=29.99,
            stock=50,
            main_image_url="/images/pedigree_adult.jpg",
            category_name="Food",
            pet_type="Dog",
            is_active=True,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        ),
        Product(
            name="Pedigree Puppy Food",
            sku=f"PEDIGREE-PUPPY-002{sku_suffix}",
            description="Pedigree puppy food",
            short_description="Pedigree puppy food",
            price=24.99,
            stock=30,
            main_image_url="/images/pedigree_puppy.jpg",
            category_name="Food",
            pet_type="Dog",
            is_active=True,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        ),
        Product(
            name="Whiskas Adult Cat Food",
            sku=f"WHISKAS-ADULT-003{sku_suffix}",
            description="Whiskas food for adult cats",
            short_description="Whiskas adult cat food",
            price=19.99,
            stock=40,
            main_image_url="/images/whiskas_adult.jpg",
            category_name="Food",
            pet_type="Cat",
            is_active=True,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        ),
        Product(
            name="Royal Canin Dog Food",
            sku=f"ROYALCANIN-DOG-004{sku_suffix}",
            description="Royal Canin food for dogs",
            short_description="Royal Canin dog food",
            price=39.99,
            stock=20,
            main_image_url="/images/royalcanin_dog.jpg",
            category_name="Food",
            pet_type="Dog",
            is_active=True,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        ),
        Product(
            name="Purina Cat Treats",
            sku=f"PURINA-TREATS-005{sku_suffix}",
            description="Purina treats for cats",
            short_description="Purina cat treats",
            price=9.99,
            stock=100,
            main_image_url="/images/purina_treats.jpg",
            category_name="Treats",
            pet_type="Cat",
            is_active=True,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        ),
    ]
    for p in products:
        _db.session.add(p)
    _db.session.commit()
    return products


def test_filter_products_by_name(client, app):
    """Test filtering products by name returns one of 5 seeded products."""

    # Test case details
    title = "Test Case: Filter Products by Name - Success (Pedigree from 5 products)"
    query = "pedigree"  # We expect to find Pedigree products
    endpoint = f"GET /api/products/search?q={query}"
    inputs = {}  # Query params only
    expected = {
        "status_code": 200,
        "success": True,
        "data_present": True,
    }

    with app.app_context():
        _print_case(title, endpoint, inputs, expected)

        # STEP 1: Ensure tables exist
        _db.create_all()

        # STEP 2: Seed 5 products in the test database
        seeded_products = _seed_five_products("")

        # Print seeded products for clarity
        print("STEP 1: Seeded 5 products in test_pettry.db:")
        simple_seeded = [
            {"name": p.name, "sku": p.sku, "pet_type": p.pet_type, "category": p.category_name}
            for p in seeded_products
        ]
        print(json.dumps(simple_seeded, indent=4))

        try:
            # STEP 2: Call the search API
            response = client.get(f"/api/products/search?q={query}")
            data = response.get_json()

            # STEP 3: Assertions
            assert response.status_code == expected["status_code"]
            assert data.get("success") == expected["success"]
            products = data.get("data", {}).get("products", [])
            assert len(products) > 0, f"No products found in response: {data}"

            # Structured actual output
            print("STEP 3: Actual response from API")
            print(f"ACTUAL STATUS: {response.status_code}")
            print("ACTUAL RESPONSE (json):")
            print(json.dumps(data, indent=4))
            print("Result: Success (Pedigree found among 5 products)")
        finally:
            # Clean up DB for isolation
            _db.session.remove()
            _db.drop_all()


def test_filter_products_by_name_no_results(client, app):
    """Test filtering products by name returns no results from the same 5 products."""

    title = "Test Case: Filter Products by Name - No Results (Search brand not in 5 products)"
    # Use same 5 seeded products conceptually, but search for a brand that's not present
    query = "drools"  # Not present in any of the 5 seeded products
    endpoint = f"GET /api/products/search?q={query}"
    inputs = {}
    expected = {
        "status_code": 200,
        "success": True,
        "data_present": False,
    }

    with app.app_context():
        _print_case(title, endpoint, inputs, expected)

        # STEP 1: Ensure tables exist
        _db.create_all()

        # STEP 2: Seed the SAME 5 products pattern as the success test
        seeded_products = _seed_five_products("-NORESULT")

        # Print seeded products for clarity
        print("STEP 1: Seeded 5 products in test_pettry.db (no 'Drools'):")
        simple_seeded = [
            {"name": p.name, "sku": p.sku, "pet_type": p.pet_type, "category": p.category_name}
            for p in seeded_products
        ]
        print(json.dumps(simple_seeded, indent=4))

        try:
            # STEP 2: Call the search API with a brand that is NOT in the 5 products
            response = client.get(f"/api/products/search?q={query}")
            data = response.get_json()

            # STEP 3: Assertions: 200 OK, success True, but no products
            assert response.status_code == expected["status_code"]
            assert data.get("success") == expected["success"]
            products = data.get("data", {}).get("products", [])
            assert len(products) == 0, f"Expected no products, but got: {products}"

            # Structured actual output
            print("STEP 3: Actual response from API")
            print(f"ACTUAL STATUS: {response.status_code}")
            print("ACTUAL RESPONSE (json):")
            print(json.dumps(data, indent=4))
            print("Result: Success (No Results from same 5 products)")
        finally:
            _db.session.remove()
            _db.drop_all()


def test_filter_products_with_animal_and_price_success(client, app):
    """Test filtering products by animal + price range returns matching products."""

    title = "Test Case: Filter Products with Animal+Price - Success (Dog 20-35)"
    endpoint = "GET /api/products/search?animal=Dog&min_price=20&max_price=35"
    inputs = {"animal": "Dog", "min_price": 20, "max_price": 35}
    expected = {
        "status_code": 200,
        "success": True,
        "data_present": True,
    }

    with app.app_context():
        _print_case(title, endpoint, inputs, expected)

        # STEP 1: Ensure tables exist
        _db.create_all()

        # STEP 2: Seed 5 products
        seeded_products = _seed_five_products("-FILTER")

        print("STEP 1: Seeded 5 products in test_pettry.db for filter test:")
        simple_seeded = [
            {"name": p.name, "sku": p.sku, "pet_type": p.pet_type, "category": p.category_name, "price": p.price}
            for p in seeded_products
        ]
        print(json.dumps(simple_seeded, indent=4))

        try:
            # STEP 2: Call the search API with filters
            response = client.get(
                "/api/products/search",
                query_string={"animal": "Dog", "min_price": 20, "max_price": 35},
            )
            data = response.get_json()

            # STEP 3: Assertions
            assert response.status_code == expected["status_code"]
            assert data.get("success") == expected["success"]
            products = data.get("data", {}).get("products", [])
            assert len(products) > 0, f"Expected some products, got: {products}"

            # Structured actual output
            print("STEP 3: Actual response from API (Dog, price 20-35)")
            print(f"ACTUAL STATUS: {response.status_code}")
            print("ACTUAL RESPONSE (json):")
            print(json.dumps(data, indent=4))
            print("Result: Success (Dog products within 20-35 found)")
        finally:
            _db.session.remove()
            _db.drop_all()


def test_filter_products_with_animal_and_price_no_results(client, app):
    """Test filtering products by animal + price range returns no products."""

    title = "Test Case: Filter Products with Animal+Price - No Results (Dog 100-200)"
    endpoint = "GET /api/products/search?animal=Dog&min_price=100&max_price=200"
    inputs = {"animal": "Dog", "min_price": 100, "max_price": 200}
    expected = {
        "status_code": 200,
        "success": True,
        "data_present": False,
    }

    with app.app_context():
        _print_case(title, endpoint, inputs, expected)

        # STEP 1: Ensure tables exist
        _db.create_all()

        # STEP 2: Seed the same 5 products
        seeded_products = _seed_five_products("-FILTER-NORESULT")

        print("STEP 1: Seeded 5 products in test_pettry.db for filter no-result test:")
        simple_seeded = [
            {"name": p.name, "sku": p.sku, "pet_type": p.pet_type, "category": p.category_name, "price": p.price}
            for p in seeded_products
        ]
        print(json.dumps(simple_seeded, indent=4))

        try:
            # STEP 2: Call the search API with a price range that excludes all Dog products
            response = client.get(
                "/api/products/search",
                query_string={"animal": "Dog", "min_price": 100, "max_price": 200},
            )
            data = response.get_json()

            # STEP 3: Assertions: 200 OK, success True, but no products
            assert response.status_code == expected["status_code"]
            assert data.get("success") == expected["success"]
            products = data.get("data", {}).get("products", [])
            assert len(products) == 0, f"Expected no products, but got: {products}"

            # Structured actual output
            print("STEP 3: Actual response from API (Dog, price 100-200)")
            print(f"ACTUAL STATUS: {response.status_code}")
            print("ACTUAL RESPONSE (json):")
            print(json.dumps(data, indent=4))
            print("Result: Success (No Dog products in 100-200 range)")
        finally:
            _db.session.remove()
            _db.drop_all()
