from models import db, Notification

def notify_admin(title, message, type="info", link=None):
    n = Notification(
        user_id=1,
        title=title,
        message=message,
        type=type,
        link=link
    )
    db.session.add(n)
    db.session.commit()