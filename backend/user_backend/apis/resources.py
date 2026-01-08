from auth import auth_bp
from user_backend.apis.user_profile import user_profile_bp
from .promotion_subscription import promotion_subscription_bp
from .product_api import product_api_bp
from .cart_and_checkout import cart_api_bp
from user_backend.apis.reviews import reviews_bp
from user_backend.apis.faqs import faqs_bp  
from user_backend.apis.pet_profile import pet_bp
from user_backend.apis.help import help_bp
from user_backend.apis.orders import orders_bp
from user_backend.apis.search_filter import search_filter_bp
from user_backend.apis.payments import payments_bp
from user_backend.apis.settings import settings_bp

def register_resources(app):
    """ Registers all API blueprints to the main Flask app.
        Keeps app.py clean. """
    app.register_blueprint(auth_bp)
    app.register_blueprint(user_profile_bp)
    app.register_blueprint(promotion_subscription_bp)
    app.register_blueprint(product_api_bp)
    app.register_blueprint(cart_api_bp)
    app.register_blueprint(reviews_bp)
    app.register_blueprint(orders_bp)
    app.register_blueprint(pet_bp)
    app.register_blueprint(help_bp)
    app.register_blueprint(faqs_bp)
    app.register_blueprint(search_filter_bp)
    app.register_blueprint(payments_bp)
    app.register_blueprint(settings_bp)

    
    print("All API blueprints registered successfully!")
