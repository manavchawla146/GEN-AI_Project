const MOCK_PRODUCT_DB = {
  "P-123": {
    "id": "P-123",
    "name": "Active Adult Dog Food",
    "description": "A high-protein, grain-free salmon and sweet potato recipe designed for active adult dogs.",
    "price": 54.99,
    "category": "food",
    "imageUrl": "https://images.unsplash.com/photo-1589924691995-400dc9ecc119?w=300&h=200&fit=crop",
    "addToCartLink": "/#/cart/add/P-123"
  },
  "P-456": {
    "id": "P-456",
    "name": "Cozy Orthopedic Pet Bed",
    "description": "A memory foam orthopedic dog bed, perfect for senior pets or large breeds with joint pain.",
    "price": 89.99,
    "category": "bedding",
    "imageUrl": "https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?w=300&h=200&fit=crop",
    "addToCartLink": "/#/cart/add/P-456"
  },
  "P-789": {
    "id": "P-789",
    "name": "Puppy Training Pads",
    "description": "Super-absorbent puppy training pads with a built-in attractant to make potty training easier.",
    "price": 29.99,
    "category": "training",
    "imageUrl": "https://images.unsplash.com/photo-1587300003388-59208cc962cb?w=300&h=200&fit=crop",
    "addToCartLink": "/#/cart/add/P-789"
  },
  "P-101": {
    "id": "P-101",
    "name": "Sensitive Stomach Cat Food",
    "description": "A gentle, easily digestible turkey and rice formula for adult cats with sensitive stomachs.",
    "price": 45.99,
    "category": "food",
    "imageUrl": "https://images.unsplash.com/photo-1545249390-6bdfa286032f?w=300&h=200&fit=crop",
    "addToCartLink": "/#/cart/add/P-101"
  }
};

export const getProductsByIds = async (ids) => {
  console.log(`MOCK_DB: Fetching products for IDs: ${ids.join(', ')}`);
  
  return new Promise((resolve) => {
    setTimeout(() => {
      const products = ids.map(id => MOCK_PRODUCT_DB[id]).filter(Boolean);
      resolve(products);
    }, 300);
  });
};