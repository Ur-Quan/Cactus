from flask import Flask, render_template, request, jsonify
from flask_cors import CORS
from models import db, Student, Course, Enrollment, Teacher, Lesson, BalanceTransaction, Attendance
from datetime import datetime, time

app = Flask(__name__)
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///sewing_school.db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
CORS(app)

db.init_app(app)
from sqlalchemy import text

# Миграция базы данных
def migrate_db():
    with app.app_context():
        inspector = db.inspect(db.engine)
        columns = [col['name'] for col in inspector.get_columns('students')]
        
        if 'balance' not in columns:
            print("Migrating: Adding balance column to students table...")
            with db.engine.connect() as conn:
                conn.execute(text('ALTER TABLE students ADD COLUMN balance FLOAT DEFAULT 0.0'))
                conn.commit()
        
        # Миграция для таблицы транзакций (если таблица уже создана)
        try:
            inspector.get_columns('balance_transactions')
            transaction_columns = [col['name'] for col in inspector.get_columns('balance_transactions')]
            if 'reason' not in transaction_columns:
                print("Migrating: Adding reason column to balance_transactions table...")
                with db.engine.connect() as conn:
                    conn.execute(text("ALTER TABLE balance_transactions ADD COLUMN reason VARCHAR(50) DEFAULT 'Внесён платёж'"))
                    conn.commit()
        except:
            pass # Таблица может еще не существовать

        # Миграция для таблицы транзакций (добавляем lesson_id)
        try:
            inspector.get_columns('balance_transactions')
            transaction_columns = [col['name'] for col in inspector.get_columns('balance_transactions')]
            if 'lesson_id' not in transaction_columns:
                print("Migrating: Adding lesson_id column to balance_transactions table...")
                with db.engine.connect() as conn:
                    conn.execute(text("ALTER TABLE balance_transactions ADD COLUMN lesson_id INTEGER REFERENCES lessons(id)"))
                    conn.commit()
        except Exception as e:
            print(f"Migration error (balance_transactions lesson_id): {e}")
            pass

        # Миграция для таблицы занятий (добавляем completed)
        try:
            inspector.get_columns('lessons')
            lesson_columns = [col['name'] for col in inspector.get_columns('lessons')]
            if 'completed' not in lesson_columns:
                print("Migrating: Adding completed column to lessons table...")
                with db.engine.connect() as conn:
                    conn.execute(text("ALTER TABLE lessons ADD COLUMN completed BOOLEAN DEFAULT 0"))
                    conn.commit()
        except Exception as e:
            print(f"Migration error (lessons): {e}")
            pass
            
        print("Migration complete.")

# Создание таблиц при первом запуске
with app.app_context():
    # Создаем таблицы, если они не существуют
    db.create_all()
    # Запускаем миграции
    migrate_db()


# ========== API для транзакций и баланса ==========

@app.route('/api/students/<int:student_id>/transactions', methods=['POST'])
def add_transaction(student_id):
    """Добавить транзакцию (пополнение/списание)"""
    try:
        student = Student.query.get_or_404(student_id)
        data = request.json
        
        amount = float(data.get('amount'))
        reason = data.get('reason', 'Внесён платёж')
        notes = data.get('notes')
        
        # Валидация знака суммы в зависимости от причины
        if reason in ['Внесён платёж', 'Скидка']:
            if amount < 0:
                raise ValueError('Сумма платежа/скидки должна быть положительной')
        else: # Списания и возвраты
            if amount >= 0:
                raise ValueError('Сумма списания/возврата должна быть отрицательной')
        
        # Создаем транзакцию
        transaction = BalanceTransaction(
            student_id=student.id,
            amount=amount,
            reason=reason,
            notes=notes
        )
        
        # Обновляем баланс
        student.balance = (student.balance or 0.0) + amount
        
        db.session.add(transaction)
        db.session.commit()
        
        return jsonify({'message': 'Transaction added', 'new_balance': student.balance}), 201
    except ValueError as e:
        return jsonify({'error': str(e)}), 400
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500

# ========== API для занятий (календарь) ==========

@app.route('/api/lessons', methods=['GET'])
def get_lessons():
    """Получить список всех занятий"""
    start_date = request.args.get('start_date')
    end_date = request.args.get('end_date')
    
    query = Lesson.query
    if start_date:
        query = query.filter(Lesson.lesson_date >= datetime.strptime(start_date, '%Y-%m-%d').date())
    if end_date:
        query = query.filter(Lesson.lesson_date <= datetime.strptime(end_date, '%Y-%m-%d').date())
    
    lessons = query.order_by(Lesson.lesson_date, Lesson.start_time).all()
    return jsonify([lesson.to_dict() for lesson in lessons])


@app.route('/api/lessons/<int:lesson_id>', methods=['GET'])
def get_lesson(lesson_id):
    """Получить информацию о занятии с посещаемостью"""
    lesson = Lesson.query.get_or_404(lesson_id)
    result = lesson.to_dict()
    
    # Получаем студентов курса
    students_data = []
    if lesson.course:
        # Активные студенты курса (или все?)
        # Лучше брать enrollments status='active'
        enrollments = Enrollment.query.filter_by(course_id=lesson.course_id, status='active').all()
        student_ids = [e.student_id for e in enrollments]
        students = Student.query.filter(Student.id.in_(student_ids)).all()
        
        # Получаем данные о посещаемости этого занятия
        attendance_map = {a.student_id: a.present for a in lesson.attendance_records}
        
        for student in students:
            students_data.append({
                'id': student.id,
                'name': student.name,
                'balance': student.balance,
                'is_present': attendance_map.get(student.id, False) # По умолчанию не присутствовал
            })
            
    result['students'] = students_data
    return jsonify(result)


@app.route('/api/lessons', methods=['POST'])
def create_lesson():
    """Создать новое занятие"""
    data = request.json
    
    lesson_date = datetime.strptime(data['lesson_date'], '%Y-%m-%d').date()
    start_time = datetime.strptime(data['start_time'], '%H:%M').time()
    end_time = datetime.strptime(data['end_time'], '%H:%M').time()
    
    lesson = Lesson(
        course_id=data.get('course_id'),
        lesson_date=lesson_date,
        start_time=start_time,
        end_time=end_time,
        notes=data.get('notes'),
        color=data.get('color', '#667eea'),
        completed=data.get('completed', False)
    )
    
    db.session.add(lesson)
    db.session.commit()
    return jsonify(lesson.to_dict()), 201


@app.route('/api/lessons/<int:lesson_id>', methods=['PUT'])
def update_lesson(lesson_id):
    """Обновить занятие (включая посещаемость и автосписание)"""
    lesson = Lesson.query.get_or_404(lesson_id)
    data = request.json
    
    # Сохраняем старое состояние completed
    was_completed = lesson.completed
    new_completed = data.get('completed', lesson.completed)
    
    # Защита от снятия галочки "Проведено", если есть автосписания
    if was_completed and not new_completed:
        # Проверяем, есть ли транзакции автосписания по этому уроку
        existing_charge = BalanceTransaction.query.filter_by(lesson_id=lesson.id, reason='Автосписание').first()
        if existing_charge:
            return jsonify({'error': 'Нельзя отменить проведение занятия, так как по нему есть автосписания. Сначала удалите транзакции вручную.'}), 400

    if data.get('lesson_date'):
        lesson.lesson_date = datetime.strptime(data['lesson_date'], '%Y-%m-%d').date()
    if data.get('start_time'):
        lesson.start_time = datetime.strptime(data['start_time'], '%H:%M').time()
    if data.get('end_time'):
        lesson.end_time = datetime.strptime(data['end_time'], '%H:%M').time()
    lesson.course_id = data.get('course_id', lesson.course_id)
    lesson.notes = data.get('notes', lesson.notes)
    lesson.color = data.get('color', lesson.color)
    lesson.completed = new_completed
    
    # Обновление посещаемости
    if 'attendance' in data:
        # data['attendance'] - список ID студентов, которые присутствовали
        present_student_ids = set(data['attendance'])
        
        # Сначала очистим старые записи (или обновим)
        # Проще удалить и создать заново или обновить существующие
        # Найдем всех студентов курса, чтобы проставить False тем, кого нет в списке
        
        # Получаем всех студентов курса
        enrollments = Enrollment.query.filter_by(course_id=lesson.course_id, status='active').all()
        all_student_ids = [e.student_id for e in enrollments]
        
        for student_id in all_student_ids:
            # Ищем запись
            att = next((a for a in lesson.attendance_records if a.student_id == student_id), None)
            is_present = student_id in present_student_ids
            
            if att:
                att.present = is_present
            else:
                att = Attendance(lesson_id=lesson.id, student_id=student_id, present=is_present)
                db.session.add(att)
                
        # АВТОСПИСАНИЕ
        # Если статус меняется на Проведено, и цена курса положительная
        if not was_completed and new_completed:
            course = lesson.course
            if course and course.price and course.price > 0:
                for student_id in present_student_ids:
                    # Проверяем, не было ли уже списания (хотя по логике не должно быть, если мы только что проставили галочку)
                    # Но на всякий случай можно проверить
                    existing = BalanceTransaction.query.filter_by(lesson_id=lesson.id, student_id=student_id, reason='Автосписание').first()
                    if not existing:
                        student = Student.query.get(student_id)
                        if student:
                            amount = -float(course.price)
                            transaction = BalanceTransaction(
                                student_id=student_id,
                                amount=amount,
                                transaction_date=lesson.lesson_date,
                                reason='Автосписание',
                                notes=f'Занятие {lesson.lesson_date}',
                                lesson_id=lesson.id
                            )
                            # student.balance обновлять не нужно, если мы не используем гибридный подход? 
                            # В add_transaction мы обновляли balance. Здесь тоже надо.
                            student.balance = (student.balance or 0.0) + amount
                            db.session.add(transaction)
    
    db.session.commit()
    return jsonify(lesson.to_dict())


@app.route('/api/lessons/<int:lesson_id>', methods=['DELETE'])
def delete_lesson(lesson_id):
    """Удалить занятие"""
    lesson = Lesson.query.get_or_404(lesson_id)
    db.session.delete(lesson)
    db.session.commit()
    return jsonify({'message': 'Lesson deleted'}), 200
@app.route('/api/students/<int:student_id>/transactions', methods=['GET'])
def get_transactions(student_id):
    """Получить историю транзакций студента"""
    transactions = BalanceTransaction.query.filter_by(student_id=student_id).order_by(BalanceTransaction.transaction_date.desc()).all()
    return jsonify([t.to_dict() for t in transactions])


@app.route('/api/transactions/<int:transaction_id>', methods=['DELETE'])
def delete_transaction(transaction_id):
    """Удалить транзакцию и откатить баланс"""
    try:
        transaction = BalanceTransaction.query.get_or_404(transaction_id)
        student = Student.query.get(transaction.student_id)
        
        # Откатываем баланс
        # Если было начисление (+), то вычитаем. Если списание (-), то вычитаем отрицательное (прибавляем)
        if student:
            student.balance = (student.balance or 0.0) - transaction.amount
            
        db.session.delete(transaction)
        db.session.commit()
        
        return jsonify({'message': 'Transaction deleted', 'new_balance': student.balance if student else 0}), 200
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500


# ========== API для студентов ==========

@app.route('/api/students', methods=['GET'])
def get_students():
    """Получить список всех студентов"""
    students = Student.query.all()
    return jsonify([student.to_dict() for student in students])


@app.route('/api/students/<int:student_id>', methods=['GET'])
def get_student(student_id):
    """Получить информацию о студенте"""
    student = Student.query.get_or_404(student_id)
    return jsonify(student.to_dict())


@app.route('/api/students', methods=['POST'])
def create_student():
    """Создать нового студента"""
    try:
        data = request.json
        student = Student(
            name=data.get('name'),
            phone=data.get('phone'),
            email=data.get('email'),
            telegram=data.get('telegram'),
            is_child=data.get('is_child', False),
            parent_name=data.get('parent_name'),
            parent_phone=data.get('parent_phone'),
            parent_email=data.get('parent_email'),
            parent_telegram=data.get('parent_telegram'),
            notes=data.get('notes')
        )
        db.session.add(student)
        db.session.commit()
        return jsonify(student.to_dict()), 201
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500


@app.route('/api/students/<int:student_id>', methods=['PUT'])
def update_student(student_id):
    """Обновить информацию о студенте"""
    student = Student.query.get_or_404(student_id)
    data = request.json
    
    student.name = data.get('name', student.name)
    student.phone = data.get('phone', student.phone)
    student.email = data.get('email', student.email)
    student.telegram = data.get('telegram', student.telegram)
    student.is_child = data.get('is_child', student.is_child)
    student.parent_name = data.get('parent_name', student.parent_name)
    student.parent_phone = data.get('parent_phone', student.parent_phone)
    student.parent_email = data.get('parent_email', student.parent_email)
    student.parent_telegram = data.get('parent_telegram', student.parent_telegram)
    student.notes = data.get('notes', student.notes)
    
    db.session.commit()
    return jsonify(student.to_dict())


@app.route('/api/students/<int:student_id>', methods=['DELETE'])
def delete_student(student_id):
    """Удалить студента"""
    student = Student.query.get_or_404(student_id)
    db.session.delete(student)
    db.session.commit()
    return jsonify({'message': 'Student deleted'}), 200


# ========== API для курсов ==========

@app.route('/api/courses', methods=['GET'])
def get_courses():
    """Получить список всех курсов"""
    courses = Course.query.all()
    return jsonify([course.to_dict() for course in courses])


@app.route('/api/courses/<int:course_id>', methods=['GET'])
def get_course(course_id):
    """Получить информацию о курсе"""
    course = Course.query.get_or_404(course_id)
    return jsonify(course.to_dict())


@app.route('/api/courses', methods=['POST'])
def create_course():
    """Создать новый курс"""
    try:
        data = request.json
        
        # Парсинг дат
        start_date = None
        end_date = None
        if data.get('start_date'):
            start_date = datetime.strptime(data['start_date'], '%Y-%m-%d').date()
        if data.get('end_date'):
            end_date = datetime.strptime(data['end_date'], '%Y-%m-%d').date()
        
        teacher_id = data.get('teacher_id')
        course = Course(
            title=data.get('title'),
            description=data.get('description'),
            duration_hours=data.get('duration_hours'),
            duration_type=data.get('duration_type', 'ongoing'),
            course_type=data.get('course_type'),
            price=data.get('price'),
            max_students=data.get('max_students'),
            teacher_id=teacher_id if teacher_id else None,
            start_date=start_date,
            end_date=end_date
        )
        db.session.add(course)
        db.session.commit()
        return jsonify(course.to_dict()), 201
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500


@app.route('/api/courses/<int:course_id>', methods=['PUT'])
def update_course(course_id):
    """Обновить информацию о курсе"""
    course = Course.query.get_or_404(course_id)
    data = request.json
    
    course.title = data.get('title', course.title)
    course.description = data.get('description', course.description)
    course.duration_hours = data.get('duration_hours', course.duration_hours)
    course.duration_type = data.get('duration_type', course.duration_type)
    course.course_type = data.get('course_type', course.course_type)
    course.price = data.get('price', course.price)
    course.max_students = data.get('max_students', course.max_students)
    teacher_id = data.get('teacher_id')
    course.teacher_id = teacher_id if teacher_id else None
    
    if data.get('start_date'):
        course.start_date = datetime.strptime(data['start_date'], '%Y-%m-%d').date()
    if data.get('end_date'):
        course.end_date = datetime.strptime(data['end_date'], '%Y-%m-%d').date()
    
    db.session.commit()
    return jsonify(course.to_dict())


@app.route('/api/courses/<int:course_id>', methods=['DELETE'])
def delete_course(course_id):
    """Удалить курс"""
    course = Course.query.get_or_404(course_id)
    db.session.delete(course)
    db.session.commit()
    return jsonify({'message': 'Course deleted'}), 200


# ========== API для записей ==========

@app.route('/api/enrollments', methods=['GET'])
def get_enrollments():
    """Получить список всех записей"""
    enrollments = Enrollment.query.all()
    return jsonify([enrollment.to_dict() for enrollment in enrollments])


@app.route('/api/enrollments', methods=['POST'])
def create_enrollment():
    """Записать студента на курс"""
    data = request.json
    
    # Проверка существования студента и курса
    student = Student.query.get_or_404(data.get('student_id'))
    course = Course.query.get_or_404(data.get('course_id'))
    
    # Проверка на дубликат записи
    existing = Enrollment.query.filter_by(
        student_id=data.get('student_id'),
        course_id=data.get('course_id'),
        status='active'
    ).first()
    
    if existing:
        return jsonify({'error': 'Student already enrolled in this course'}), 400
    
    enrollment = Enrollment(
        student_id=data.get('student_id'),
        course_id=data.get('course_id'),
        status=data.get('status', 'active'),
        payment_status=data.get('payment_status', 'pending'),
        notes=data.get('notes')
    )
    db.session.add(enrollment)
    db.session.commit()
    return jsonify(enrollment.to_dict()), 201


@app.route('/api/enrollments/<int:enrollment_id>', methods=['GET'])
def get_enrollment(enrollment_id):
    """Получить информацию о записи"""
    enrollment = Enrollment.query.get_or_404(enrollment_id)
    return jsonify(enrollment.to_dict())


@app.route('/api/enrollments/<int:enrollment_id>', methods=['PUT'])
def update_enrollment(enrollment_id):
    """Обновить запись"""
    enrollment = Enrollment.query.get_or_404(enrollment_id)
    data = request.json
    
    enrollment.status = data.get('status', enrollment.status)
    enrollment.payment_status = data.get('payment_status', enrollment.payment_status)
    enrollment.notes = data.get('notes', enrollment.notes)
    
    db.session.commit()
    return jsonify(enrollment.to_dict())


@app.route('/api/enrollments/<int:enrollment_id>', methods=['DELETE'])
def delete_enrollment(enrollment_id):
    """Удалить запись"""
    enrollment = Enrollment.query.get_or_404(enrollment_id)
    db.session.delete(enrollment)
    db.session.commit()
    return jsonify({'message': 'Enrollment deleted'}), 200


# ========== API для преподавателей ==========

@app.route('/api/teachers', methods=['GET'])
def get_teachers():
    """Получить список всех преподавателей"""
    teachers = Teacher.query.all()
    return jsonify([teacher.to_dict() for teacher in teachers])


@app.route('/api/teachers/<int:teacher_id>', methods=['GET'])
def get_teacher(teacher_id):
    """Получить информацию о преподавателе"""
    teacher = Teacher.query.get_or_404(teacher_id)
    return jsonify(teacher.to_dict())


@app.route('/api/teachers', methods=['POST'])
def create_teacher():
    """Создать нового преподавателя"""
    data = request.json
    teacher = Teacher(
        name=data.get('name'),
        phone=data.get('phone'),
        email=data.get('email'),
        telegram=data.get('telegram')
    )
    db.session.add(teacher)
    db.session.commit()
    return jsonify(teacher.to_dict()), 201


@app.route('/api/teachers/<int:teacher_id>', methods=['PUT'])
def update_teacher(teacher_id):
    """Обновить информацию о преподавателе"""
    teacher = Teacher.query.get_or_404(teacher_id)
    data = request.json
    
    teacher.name = data.get('name', teacher.name)
    teacher.phone = data.get('phone', teacher.phone)
    teacher.email = data.get('email', teacher.email)
    teacher.telegram = data.get('telegram', teacher.telegram)
    
    db.session.commit()
    return jsonify(teacher.to_dict())


@app.route('/api/teachers/<int:teacher_id>', methods=['DELETE'])
def delete_teacher(teacher_id):
    """Удалить преподавателя"""
    teacher = Teacher.query.get_or_404(teacher_id)
    db.session.delete(teacher)
    db.session.commit()
    return jsonify({'message': 'Teacher deleted'}), 200


# ========== API для занятий (календарь) ==========




# ========== Веб-интерфейс ==========

@app.route('/')
def index():
    """Главная страница"""
    return render_template('index.html')


if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
