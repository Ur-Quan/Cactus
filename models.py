from flask_sqlalchemy import SQLAlchemy
from datetime import datetime

db = SQLAlchemy()


class Student(db.Model):
    """Модель студента"""
    __tablename__ = 'students'
    
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    phone = db.Column(db.String(20))
    email = db.Column(db.String(100))
    telegram = db.Column(db.String(100))
    is_child = db.Column(db.Boolean, default=False)
    parent_name = db.Column(db.String(100))
    parent_phone = db.Column(db.String(20))
    parent_email = db.Column(db.String(100))
    parent_telegram = db.Column(db.String(100))
    notes = db.Column(db.Text)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    balance = db.Column(db.Float, default=0.0)
    
    # Связь с записями на курсы
    enrollments = db.relationship('Enrollment', back_populates='student', cascade='all, delete-orphan')
    transactions = db.relationship('BalanceTransaction', back_populates='student', cascade='all, delete-orphan')
    
    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'phone': self.phone,
            'email': self.email,
            'telegram': self.telegram,
            'is_child': self.is_child,
            'parent_name': self.parent_name,
            'parent_phone': self.parent_phone,
            'parent_email': self.parent_email,
            'parent_telegram': self.parent_telegram,
            'notes': self.notes,
            'balance': self.balance,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }


class BalanceTransaction(db.Model):
    """История изменений баланса"""
    __tablename__ = 'balance_transactions'

    id = db.Column(db.Integer, primary_key=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False)
    amount = db.Column(db.Float, nullable=False)  # + пополнение, - списание
    transaction_date = db.Column(db.Date, nullable=False, default=datetime.utcnow)
    reason = db.Column(db.String(50), nullable=False, default='Внесён платёж') # Причина
    notes = db.Column(db.String(255))
    lesson_id = db.Column(db.Integer, db.ForeignKey('lessons.id'), nullable=True) # Связь с занятием
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    student = db.relationship('Student', back_populates='transactions')
    lesson = db.relationship('Lesson')

    def to_dict(self):
        return {
            'id': self.id,
            'student_id': self.student_id,
            'amount': self.amount,
            'transaction_date': self.transaction_date.isoformat() if self.transaction_date else None,
            'reason': self.reason,
            'notes': self.notes,
            'lesson_id': self.lesson_id,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }


class Teacher(db.Model):
    """Модель преподавателя"""
    __tablename__ = 'teachers'
    
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    phone = db.Column(db.String(20))
    email = db.Column(db.String(100))
    telegram = db.Column(db.String(100))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    
    # Связь с курсами
    courses = db.relationship('Course', back_populates='teacher', cascade='all, delete-orphan')
    
    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'phone': self.phone,
            'email': self.email,
            'telegram': self.telegram,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }


class Course(db.Model):
    """Модель курса"""
    __tablename__ = 'courses'
    
    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(200), nullable=False)
    description = db.Column(db.Text)
    duration_hours = db.Column(db.Integer)  # Продолжительность в часах
    duration_type = db.Column(db.String(20), default='ongoing')  # ongoing, one-time
    course_type = db.Column(db.String(50))  # программа, мастер-класс, индивидуальное, коворкинг, субаренда
    price = db.Column(db.Numeric(10, 2))  # Цена курса
    max_students = db.Column(db.Integer)  # Максимальное количество студентов
    teacher_id = db.Column(db.Integer, db.ForeignKey('teachers.id'))
    start_date = db.Column(db.Date)
    end_date = db.Column(db.Date)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    
    # Связи
    teacher = db.relationship('Teacher', back_populates='courses')
    enrollments = db.relationship('Enrollment', back_populates='course', cascade='all, delete-orphan')
    lessons = db.relationship('Lesson', back_populates='course', cascade='all, delete-orphan')
    
    def to_dict(self):
        return {
            'id': self.id,
            'title': self.title,
            'description': self.description,
            'duration_hours': self.duration_hours,
            'duration_type': self.duration_type,
            'course_type': self.course_type,
            'price': float(self.price) if self.price else None,
            'max_students': self.max_students,
            'teacher_id': self.teacher_id,
            'teacher_name': self.teacher.name if self.teacher else None,
            'start_date': self.start_date.isoformat() if self.start_date else None,
            'end_date': self.end_date.isoformat() if self.end_date else None,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'current_students': len(self.enrollments)
        }


class Enrollment(db.Model):
    """Модель записи студента на курс"""
    __tablename__ = 'enrollments'
    
    id = db.Column(db.Integer, primary_key=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False)
    course_id = db.Column(db.Integer, db.ForeignKey('courses.id'), nullable=False)
    enrolled_at = db.Column(db.DateTime, default=datetime.utcnow)
    status = db.Column(db.String(20), default='active')  # active, completed, cancelled
    payment_status = db.Column(db.String(20), default='pending')  # pending, paid, partial
    notes = db.Column(db.Text)
    
    # Связи
    student = db.relationship('Student', back_populates='enrollments')
    course = db.relationship('Course', back_populates='enrollments')
    
    def to_dict(self):
        return {
            'id': self.id,
            'student_id': self.student_id,
            'course_id': self.course_id,
            'student_name': self.student.name if self.student else None,
            'course_title': self.course.title if self.course else None,
            'enrolled_at': self.enrolled_at.isoformat() if self.enrolled_at else None,
            'status': self.status,
            'payment_status': self.payment_status,
            'notes': self.notes
        }


class Lesson(db.Model):
    """Модель занятия (для календаря)"""
    __tablename__ = 'lessons'
    
    id = db.Column(db.Integer, primary_key=True)
    course_id = db.Column(db.Integer, db.ForeignKey('courses.id'), nullable=False)
    lesson_date = db.Column(db.Date, nullable=False)
    start_time = db.Column(db.Time, nullable=False)
    end_time = db.Column(db.Time, nullable=False)
    notes = db.Column(db.Text)
    color = db.Column(db.String(20), default='#3788d8') # Цвет занятия
    completed = db.Column(db.Boolean, default=False) # Проведено ли занятие
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    
    course = db.relationship('Course', back_populates='lessons')
    attendance_records = db.relationship('Attendance', back_populates='lesson', cascade='all, delete-orphan')
    
    def to_dict(self):
        return {
            'id': self.id,
            'course_id': self.course_id,
            'course_name': self.course.title if self.course else 'Unknown',
            'lesson_date': self.lesson_date.isoformat(),
            'start_time': self.start_time.strftime('%H:%M'),
            'end_time': self.end_time.strftime('%H:%M'),
            'notes': self.notes,
            'color': self.color,
            'completed': self.completed,
            'course_price': self.course.price if self.course else 0,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }


class Attendance(db.Model):
    """Посещаемость"""
    __tablename__ = 'attendance'
    
    id = db.Column(db.Integer, primary_key=True)
    lesson_id = db.Column(db.Integer, db.ForeignKey('lessons.id'), nullable=False)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False)
    present = db.Column(db.Boolean, default=False)
    
    lesson = db.relationship('Lesson', back_populates='attendance_records')
    student = db.relationship('Student') # Односторонняя связь или добавить back_populates в Student если нужно
    
    __table_args__ = (db.UniqueConstraint('lesson_id', 'student_id', name='unique_lesson_student_attendance'),)
