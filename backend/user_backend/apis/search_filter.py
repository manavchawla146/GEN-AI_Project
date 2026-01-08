from flask import Blueprint, request, jsonify
from models import db, Product
from sqlalchemy import or_, and_, func, case, desc

search_filter_bp = Blueprint("search_filter_bp", __name__)


def calculate_similarity(str1, str2):
    """Calculate Levenshtein similarity between two strings (0-1 scale)"""
    str1 = str1.lower()
    str2 = str2.lower()
    
    if str1 == str2:
        return 1.0
    if str1 in str2 or str2 in str1:
        return 0.9
    
    len1, len2 = len(str1), len(str2)
    if len1 > len2:
        str1, str2 = str2, str1
        len1, len2 = len2, len1
    
    current_row = range(len1 + 1)
    for i in range(1, len2 + 1):
        previous_row, current_row = current_row, [i] + [0] * len1
        for j in range(1, len1 + 1):
            add, delete, change = previous_row[j] + 1, current_row[j-1] + 1, previous_row[j-1]
            if str1[j-1] != str2[i-1]:
                change += 1
            current_row[j] = min(add, delete, change)
    
    distance = current_row[len1]
    max_len = max(len(str1), len2)
    return 1 - (distance / max_len) if max_len > 0 else 0


def parse_price_range(price_range):
    """Convert price range string to min/max values"""
    if not price_range or price_range == 'All Prices':
        return None, None
    
    price_map = {
        'Under $20': (0, 20), 'Under ₹20': (0, 20),
        '$20 - $50': (20, 50), '₹20 - ₹50': (20, 50),
        '$50 - $100': (50, 100), '₹50 - ₹100': (50, 100),
        'Over $100': (100, float('inf')), 'Over ₹100': (100, float('inf'))
    }
    return price_map.get(price_range, (None, None))


def parse_rating(rating_str):
    """Convert rating string to numeric value"""
    if not rating_str or rating_str == 'All Ratings':
        return None
    try:
        return float(rating_str.split('★')[0].strip())
    except:
        return None


def parse_tags_from_string(tags_string):
    """Convert comma-separated tags to list"""
    if not tags_string or not isinstance(tags_string, str):
        return []
    tags = [tag.strip() for tag in tags_string.split(',')]
    return [tag for tag in tags if tag]


def compute_stock_message(stock):
    """Returns stock status and message"""
    try:
        stock = int(stock) if stock is not None else 0
    except:
        stock = 0
    
    if stock <= 0:
        return ("out_of_stock", "Out of Stock")
    if stock < 10:
        return ("low", f"Only {stock} left")
    if stock < 20:
        return ("limited", "Limited Stock")
    return ("in_stock", "In Stock")


def serialize_product(product):
    """Serialize Product model to JSON-friendly dict"""
    price = product.price or 0.0
    discount_price = product.discount_price
    current_price = discount_price if (discount_price and discount_price > 0) else price
    
    discount_percent = None
    if discount_price and price and discount_price < price:
        try:
            discount_percent = int(round((price - discount_price) * 100.0 / price))
        except:
            pass
    
    stock = product.stock if product.stock is not None else 0
    stock_key, stock_msg = compute_stock_message(stock)
    available = stock > 0 and product.is_active
    
    return {
        'product_id': product.product_id,
        'id': product.product_id,
        'name': product.name,
        'sku': product.sku,
        'description': product.description,
        'short_description': product.short_description,
        'price': round(current_price, 2),
        'current_price': round(current_price, 2),
        'originalPrice': round(price, 2) if discount_percent else None,
        'discount_price': discount_price,
        'price_raw': price,
        'discount': discount_percent,
        'is_discounted': discount_price is not None and discount_price < price,
        'stock': stock,
        'in_stock': stock > 0,
        'stock_status': stock_key,
        'stock_message': stock_msg,
        'available': available,
        'main_image_url': product.main_image_url,
        'image': product.main_image_url,
        'pet_type': product.pet_type,
        'petType': product.pet_type,
        'category_name': product.category_name,
        'category': product.category_name,
        'tags': product.tags,
        'tag_list': parse_tags_from_string(product.tags),
        'avg_rating': round(product.avg_rating, 1) if product.avg_rating else 0.0,
        'rating': round(product.avg_rating or 0),
        'review_count': product.review_count or 0,
        'is_featured': product.is_featured,
        'is_active': product.is_active,
        'created_at': product.created_at.isoformat() if product.created_at else None,
        'weight': product.weight,
        'dimensions': product.dimensions,
        'vet_recommended': getattr(product, 'vet_recommended', False),
        'recommended_by_vet': getattr(product, 'recommended_by_vet', False),
    }


def build_intelligent_search_conditions(search_query):
    """
    Build intelligent search conditions for generic queries like:
    - "cat food", "dog bed", "fish medicine", "bird toy"
    - "fish vet", "cat accessory", "hamster food"
    
    Strategy (ORDERED by priority):
    1. Exact phrase match in name/tags (highest priority)
    2. Multi-word: Pet type + Category/Tag combination (STRICT AND)
    3. Multi-word: FALLBACK - Either word matches pet type OR category (more flexible)
    4. Single word: Match in name, pet type, category, or tags
    5. Vet recommended special handling
    """
    
    search_query_lower = search_query.lower().strip()
    search_words = [w.strip() for w in search_query_lower.split() if len(w.strip()) >= 2]
    
    if not search_words:
        return []
    
    exact_pattern = f"%{search_query_lower}%"
    
    conditions = []

    exact_in_name_or_tags = or_(
        Product.name.ilike(exact_pattern),
        Product.tags.ilike(exact_pattern),
        Product.description.ilike(exact_pattern)
    )
    conditions.append(exact_in_name_or_tags)

    if len(search_words) == 2:
        word1, word2 = search_words[0], search_words[1]
        
        pet_cat_combo1 = and_(
            Product.pet_type.ilike(f"%{word1}%"),
            Product.category_name.ilike(f"%{word2}%")
        )
        
        pet_cat_combo2 = and_(
            Product.pet_type.ilike(f"%{word2}%"),
            Product.category_name.ilike(f"%{word1}%")
        )
        
        pet_tag_combo1 = and_(
            Product.pet_type.ilike(f"%{word1}%"),
            Product.tags.ilike(f"%{word2}%")
        )
        
        pet_tag_combo2 = and_(
            Product.pet_type.ilike(f"%{word2}%"),
            Product.tags.ilike(f"%{word1}%")
        )

        both_in_name = and_(
            Product.name.ilike(f"%{word1}%"),
            Product.name.ilike(f"%{word2}%")
        )

        fallback_combo1 = and_(
            Product.pet_type.ilike(f"%{word1}%"),
            or_(
                Product.category_name.ilike(f"%{word2}%"),
                Product.tags.ilike(f"%{word2}%"),
                Product.name.ilike(f"%{word2}%")
            )
        )
        
        fallback_combo2 = and_(
            Product.pet_type.ilike(f"%{word2}%"),
            or_(
                Product.category_name.ilike(f"%{word1}%"),
                Product.tags.ilike(f"%{word1}%"),
                Product.name.ilike(f"%{word1}%")
            )
        )
        
        multi_word_condition = or_(
            pet_cat_combo1,
            pet_cat_combo2,
            pet_tag_combo1,
            pet_tag_combo2,
            both_in_name,
            fallback_combo1,  
            fallback_combo2   
        )
        
        conditions.append(multi_word_condition)

        vet_keywords = ['vet', 'veterinary', 'veterinarian', 'recommended']
        if any(word in vet_keywords for word in search_words):
            pet_words = [w for w in search_words if w not in vet_keywords]
            if pet_words:
                try:
                    vet_condition = and_(
                        Product.vet_recommended == True,
                        or_(
                            Product.pet_type.ilike(f"%{pet_words[0]}%"),
                            Product.name.ilike(f"%{pet_words[0]}%")
                        )
                    )
                    conditions.append(vet_condition)
                except AttributeError:
                    pass
            else:
                try:
                    conditions.append(Product.vet_recommended == True)
                except AttributeError:
                    pass
    
    elif len(search_words) == 1:
        word = search_words[0]
        word_pattern = f"%{word}%"
        
        single_word_condition = or_(
            Product.name.ilike(word_pattern),
            Product.pet_type.ilike(word_pattern),
            Product.category_name.ilike(word_pattern),
            Product.tags.ilike(word_pattern),
            Product.description.ilike(word_pattern),
            Product.short_description.ilike(word_pattern)
        )
        conditions.append(single_word_condition)
        
        if word in ['vet', 'veterinary', 'veterinarian']:
            try:
                conditions.append(Product.vet_recommended == True)
            except AttributeError:
                pass

    else:
        all_words_conditions = []
        for word in search_words:
            word_pattern = f"%{word}%"
            all_words_conditions.append(
                or_(
                    Product.name.ilike(word_pattern),
                    Product.pet_type.ilike(word_pattern),
                    Product.category_name.ilike(word_pattern),
                    Product.tags.ilike(word_pattern),
                    Product.description.ilike(word_pattern)
                )
            )
        
        conditions.append(and_(*all_words_conditions))
    
    return conditions


def calculate_search_relevance_score(product, search_query):
    """
    Calculate relevance score for ranking results
    Higher score = more relevant
    
    CRITICAL: For multi-word queries like "dog food", heavily penalize
    products that don't match BOTH the pet type AND category/tag
    """
    score = 0
    search_lower = search_query.lower()
    search_words = [w.strip() for w in search_lower.split() if len(w.strip()) >= 2]
    
    product_name_lower = (product.name or '').lower()
    product_tags_lower = (product.tags or '').lower()
    product_desc_lower = (product.description or '').lower()
    product_pet_lower = (product.pet_type or '').lower()
    product_cat_lower = (product.category_name or '').lower()
    

    if search_lower == product_name_lower:
        score += 1000
    elif search_lower in product_name_lower:
        score += 500
    
    if search_lower in product_tags_lower:
        score += 400
    
    if product_name_lower.startswith(search_lower):
        score += 300
    
 
    if len(search_words) == 2:
        word1, word2 = search_words[0], search_words[1]
        
        
        pet_cat_match = False

        if word1 in product_pet_lower and word2 in product_cat_lower:
            score += 800  
            pet_cat_match = True
        
        elif word2 in product_pet_lower and word1 in product_cat_lower:
            score += 800
            pet_cat_match = True

        pet_tag_match = False
        if word1 in product_pet_lower and word2 in product_tags_lower:
            score += 750
            pet_tag_match = True
        elif word2 in product_pet_lower and word1 in product_tags_lower:
            score += 750
            pet_tag_match = True

        both_in_name = word1 in product_name_lower and word2 in product_name_lower
        if both_in_name:
            score += 600
        
        if not pet_cat_match and not pet_tag_match and not both_in_name:
            if (word1 in product_pet_lower or word2 in product_pet_lower):
                if not (word1 in product_cat_lower or word2 in product_cat_lower or
                       word1 in product_tags_lower or word2 in product_tags_lower):
                    score -= 500 
            
       
            if (word1 in product_cat_lower or word2 in product_cat_lower):
                if not (word1 in product_pet_lower or word2 in product_pet_lower):
                    score -= 500 
    
    elif len(search_words) == 1:
        word = search_words[0]

        if word in product_name_lower:
            score += 200
        if word in product_pet_lower:
            score += 150
        if word in product_cat_lower:
            score += 120
        if word in product_tags_lower:
            score += 100
        if word in product_desc_lower:
            score += 50

    else:
        matches = 0
        for word in search_words:
            if (word in product_name_lower or word in product_pet_lower or
                word in product_cat_lower or word in product_tags_lower):
                matches += 1
        match_ratio = matches / len(search_words)
        score += int(match_ratio * 500)
    
    if hasattr(product, 'vet_recommended') and product.vet_recommended:
        vet_keywords = ['vet', 'veterinary', 'recommended']
        if any(word in vet_keywords for word in search_words):
            score += 200
    
    score += (product.avg_rating or 0) * 10
    score += min((product.review_count or 0), 50)
    
    if product.is_featured:
        score += 50
    
    return score


@search_filter_bp.get("/api/products/search")
def search_products():
    """
    Enhanced search endpoint with intelligent query handling
    """

    search_query = request.args.get('q', '').strip()
    animal = request.args.get('animal', '').strip()
    category = request.args.get('category', '').strip()
    rating_filter = request.args.get('rating', '').strip()
    tags_param = request.args.get('tags', '').strip()
    page = int(request.args.get('page', 1))
    limit = int(request.args.get('limit', 20))
    sort_by = request.args.get('sort', 'relevance')
    
    min_price_param = request.args.get('min_price', '').strip()
    max_price_param = request.args.get('max_price', '').strip()
    
    selected_tags = [t.strip() for t in tags_param.split(',') if t.strip()] if tags_param else []
    
    print(f"\n{'='*60}")
    print(f"SEARCH REQUEST:")
    print(f"  Query: {search_query}")
    print(f"  Animal: {animal}")
    print(f"  Category: {category}")
    print(f"  Min Price: {min_price_param}")
    print(f"  Max Price: {max_price_param}")
    print(f"  Rating: {rating_filter}")
    print(f"  Tags: {selected_tags}")
    print(f"{'='*60}\n")
    
    query = Product.query.filter_by(is_active=True)
    
    if search_query:
        search_conditions = build_intelligent_search_conditions(search_query)
        if search_conditions:
            query = query.filter(or_(*search_conditions))
            print(f"Applied search conditions for: {search_query}")
            print(f"Number of conditions: {len(search_conditions)}")

            all_active = Product.query.filter_by(is_active=True).all()
            print(f"\nDatabase Analysis:")
            print(f"  Total active products: {len(all_active)}")
            dog_products = [p for p in all_active if 'dog' in (p.pet_type or '').lower()]
            print(f"  Products with 'dog' in pet_type: {len(dog_products)}")
            if dog_products:
                print(f"    Examples: {[p.name[:30] for p in dog_products[:3]]}")

            food_products = [p for p in all_active if 'food' in (p.category_name or '').lower()]
            print(f"  Products with 'food' in category: {len(food_products)}")
            if food_products:
                print(f"    Examples: {[p.name[:30] for p in food_products[:3]]}")

            dog_food = [p for p in all_active if 'dog' in (p.pet_type or '').lower() and 'food' in (p.category_name or '').lower()]
            print(f"  Products with dog+food combo: {len(dog_food)}")
            if dog_food:
                print(f"    Products: {[f'{p.name[:30]} (Pet:{p.pet_type}, Cat:{p.category_name})' for p in dog_food]}")

            temp_results = query.all()
            print(f"\nQuery returned {len(temp_results)} products after search conditions")
            if temp_results:
                print(f"  First 3 results: {[(p.name[:30], p.pet_type, p.category_name) for p in temp_results[:3]]}")
    
    if animal and animal != 'All Animals':
        query = query.filter_by(pet_type=animal)
        print(f"Applied animal filter: {animal}")
    
    if category and category != 'All Categories':
        query = query.filter_by(category_name=category)
        print(f"Applied category filter: {category}")
    
    min_price = None
    max_price = None
    
    if min_price_param:
        try:
            min_price = float(min_price_param)
        except (ValueError, TypeError):
            pass
    
    if max_price_param:
        try:
            max_price = float(max_price_param)
        except (ValueError, TypeError):
            pass
    
    if min_price is not None or max_price is not None:
        temp_products = query.all()
        filtered_product_ids = []
        
        for product in temp_products:
            effective_price = product.discount_price if (product.discount_price and product.discount_price > 0) else product.price
            
           
            passes_filter = True
            if min_price is not None and effective_price < min_price:
                passes_filter = False
            if max_price is not None and effective_price > max_price:
                passes_filter = False
            
            if passes_filter:
                filtered_product_ids.append(product.product_id)
        
        if filtered_product_ids:
            query = query.filter(Product.product_id.in_(filtered_product_ids))
        else:
            query = query.filter(Product.product_id == -1)
        
        print(f"Applied price filter: ${min_price} - ${max_price}")
        print(f"Products matching price range: {len(filtered_product_ids)}")
    
    min_rating = parse_rating(rating_filter)
    if min_rating is not None:
        query = query.filter(Product.avg_rating >= min_rating)
        print(f"Applied rating filter: >= {min_rating}")
   
    if selected_tags:
        for tag in selected_tags:
            query = query.filter(Product.tags.ilike(f"%{tag}%"))
        print(f"Applied tags filter: {selected_tags}")
    
    
    all_products = query.all()
    print(f"\nTotal products after all filters: {len(all_products)}")
    
    if search_query and sort_by == 'relevance':
        products_with_scores = [
            (product, calculate_search_relevance_score(product, search_query))
            for product in all_products
        ]
        products_with_scores.sort(key=lambda x: x[1], reverse=True)
        sorted_products = [p[0] for p in products_with_scores]
        
        print(f"\nTop 5 products by relevance score:")
        for i, (prod, score) in enumerate(products_with_scores[:5]):
            print(f"  {i+1}. {prod.name[:40]} - Score: {score} (Pet: {prod.pet_type}, Cat: {prod.category_name})")
        
        print(f"Sorted by relevance")
    else:
        sort_options = {
            'price_asc': Product.price.asc(),
            'price_desc': Product.price.desc(),
            'rating': Product.avg_rating.desc(),
            'newest': Product.created_at.desc(),
            'popular': Product.review_count.desc(),
            'name_asc': Product.name.asc(),
            'name_desc': Product.name.desc()
        }
        order_by = sort_options.get(sort_by, Product.created_at.desc())

        query = Product.query.filter_by(is_active=True)
        
        if search_query:
            search_conditions = build_intelligent_search_conditions(search_query)
            if search_conditions:
                query = query.filter(or_(*search_conditions))
        
        if animal and animal != 'All Animals':
            query = query.filter_by(pet_type=animal)
        
        if category and category != 'All Categories':
            query = query.filter_by(category_name=category)

        if min_price is not None or max_price is not None:
            temp_products = query.all()
            filtered_product_ids = []
            
            for product in temp_products:
                effective_price = product.discount_price if (product.discount_price and product.discount_price > 0) else product.price
                passes_filter = True
                if min_price is not None and effective_price < min_price:
                    passes_filter = False
                if max_price is not None and effective_price > max_price:
                    passes_filter = False
                
                if passes_filter:
                    filtered_product_ids.append(product.product_id)
            
            if filtered_product_ids:
                query = query.filter(Product.product_id.in_(filtered_product_ids))
            else:
                query = query.filter(Product.product_id == -1)
        
        if min_rating is not None:
            query = query.filter(Product.avg_rating >= min_rating)
        
        if selected_tags:
            for tag in selected_tags:
                query = query.filter(Product.tags.ilike(f"%{tag}%"))
        
        sorted_products = query.order_by(order_by).all()
        print(f"Sorted by: {sort_by}")
    
    
    total_count = len(sorted_products)
    
    offset = (page - 1) * limit
    paginated_products = sorted_products[offset:offset + limit]
    
    products_data = [serialize_product(p) for p in paginated_products]
    
    if products_data:
        print(f"\nFirst 5 products in results:")
        for i, p in enumerate(products_data[:5]):
            print(f"  {i+1}. {p['name'][:40]} - Price: ${p['current_price']}")
    
    total_pages = (total_count + limit - 1) // limit
    has_next = page < total_pages
    has_prev = page > 1
    
    response = {
        "success": True,
        "data": {
            "products": products_data,
            "pagination": {
                "total": total_count,
                "page": page,
                "limit": limit,
                "total_pages": total_pages,
                "has_next": has_next,
                "has_prev": has_prev
            },
            "filters_applied": {
                "query": search_query if search_query else None,
                "animal": animal if animal and animal != 'All Animals' else None,
                "category": category if category and category != 'All Categories' else None,
                "min_price": min_price,
                "max_price": max_price,
                "min_rating": min_rating,
                "tags": selected_tags if selected_tags else []
            }
        }
    }
    
    print(f"\nReturning {len(products_data)} products (page {page}/{total_pages})")
    print(f"{'='*60}\n")
    
    return jsonify(response), 200


@search_filter_bp.get("/api/filters")
def get_filter_options():
    """Get available filter options"""
    try:
        animals = [row[0] for row in db.session.query(Product.pet_type).distinct().all() if row[0]]
        categories = [row[0] for row in db.session.query(Product.category_name).distinct().all() if row[0]]
        
        all_tags = []
        for tags_string in db.session.query(Product.tags).distinct():
            if tags_string[0]:
                all_tags.extend(parse_tags_from_string(tags_string[0]))
        
        unique_tags = sorted(list(dict.fromkeys(all_tags)))
        
        price_ranges = ['All Prices', 'Under ₹20', '₹20 - ₹50', '₹50 - ₹100', 'Over ₹100']
        ratings = ['All Ratings', '4★ & Above', '3★ & Above', '2★ & Above', '1★ & Above']
        
        return jsonify({
            "success": True,
            "data": {
                "animals": ["All Animals"] + animals,
                "categories": ["All Categories"] + categories,
                "tags": unique_tags,
                "price_ranges": price_ranges,
                "ratings": ratings
            }
        }), 200
    except Exception as e:
        return jsonify({"success": False, "message": str(e)}), 500


@search_filter_bp.get("/api/filters/price-range")
def get_price_range():
    """Get min/max prices for slider"""
    try:
        products = Product.query.filter_by(is_active=True).all()
        
        if not products:
            return jsonify({"success": True, "data": {"min_price": 0, "max_price": 1000}}), 200
        
        prices = []
        for product in products:
            effective_price = product.discount_price if (product.discount_price and product.discount_price > 0) else product.price
            if effective_price:
                prices.append(effective_price)
        
        if not prices:
            return jsonify({"success": True, "data": {"min_price": 0, "max_price": 1000}}), 200
        
        min_price = int(min(prices))
        max_price = int(max(prices))
        
        return jsonify({
            "success": True,
            "data": {"min_price": min_price, "max_price": max_price}
        }), 200
    except Exception as e:
        return jsonify({"success": False, "message": str(e)}), 500


@search_filter_bp.get("/api/products/featured")
def get_featured_products():
    """Get featured products"""
    limit = int(request.args.get('limit', 10))
    products = Product.query.filter_by(is_active=True, is_featured=True)\
        .order_by(Product.avg_rating.desc()).limit(limit).all()
    
    return jsonify({
        "success": True,
        "data": {"products": [serialize_product(p) for p in products], "count": len(products)}
    }), 200


@search_filter_bp.get("/api/products/<int:product_id>")
def get_product_detail(product_id):
    """Get single product details"""
    product = Product.query.filter_by(product_id=product_id, is_active=True).first()
    
    if not product:
        return jsonify({"success": False, "message": "Product not found"}), 404
    
    return jsonify({"success": True, "data": {"product": serialize_product(product)}}), 200


@search_filter_bp.get("/api/products/suggestions")
def get_product_suggestions():
    """
    Get fuzzy suggestions for voice search corrections
    Enhanced to handle generic queries
    """
    query_text = request.args.get('q', '').strip().lower()
    limit = int(request.args.get('limit', 10))
    
    if not query_text or len(query_text) < 2:
        return jsonify({"success": True, "data": {"suggestions": []}}), 200
    
    try:
        products = Product.query.filter_by(is_active=True).all()
        query_words = [w.strip() for w in query_text.split() if len(w.strip()) >= 2]
        
        suggestions = []
        for product in products:
            product_name_lower = product.name.lower()
            product_tags_lower = (product.tags or '').lower()
            product_pet = (product.pet_type or '').lower()
            product_cat = (product.category_name or '').lower()

            name_similarity = calculate_similarity(query_text, product_name_lower)
            
            substring_score = 0.8 if query_text in product_name_lower else 0

            combo_score = 0
            if len(query_words) == 2:
                word1, word2 = query_words[0], query_words[1]
                if ((word1 in product_pet and word2 in product_cat) or
                    (word2 in product_pet and word1 in product_cat) or
                    (word1 in product_pet and word2 in product_tags_lower) or
                    (word2 in product_pet and word1 in product_tags_lower)):
                    combo_score = 0.85

            max_word_sim = 0
            if query_words:
                for query_word in query_words:
                    for product_word in product_name_lower.split():
                        sim = calculate_similarity(query_word, product_word)
                        max_word_sim = max(max_word_sim, sim)

                    if product_tags_lower:
                        for tag in product_tags_lower.split(','):
                            sim = calculate_similarity(query_word, tag.strip())
                            max_word_sim = max(max_word_sim, sim)
            
            best_similarity = max(name_similarity, substring_score, combo_score, max_word_sim)
            
            if best_similarity > 0.6:
                match_reason = 'exact' if substring_score > 0 else \
                              'combo' if combo_score > 0 else \
                              'partial' if max_word_sim > 0.7 else 'fuzzy'
                
                suggestions.append({
                    'product': serialize_product(product),
                    'similarity': round(best_similarity, 2),
                    'match_reason': match_reason
                })
        
        suggestions.sort(key=lambda x: x['similarity'], reverse=True)
        suggestions = suggestions[:limit]
        
        return jsonify({
            "success": True,
            "data": {"query": query_text, "suggestions": suggestions, "count": len(suggestions)}
        }), 200
    except Exception as e:
        return jsonify({"success": False, "message": str(e)}), 500