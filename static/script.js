// Обработка выпадающего меню профиля
document.getElementById('profile-trigger').addEventListener('click', (e) => {
    e.stopPropagation();
    document.getElementById('profile-dropdown').classList.toggle('active');
});

// Закрытие дропдауна при клике вне его
document.addEventListener('click', () => {
    document.getElementById('profile-dropdown').classList.remove('active');
});

// Переключение вкладок
document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const tabName = btn.dataset.tab;

        // Убираем активный класс со всех кнопок и вкладок
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

        // Активируем выбранную вкладку
        btn.classList.add('active');
        document.getElementById(`${tabName}-tab`).classList.add('active');

        // Загружаем данные для активной вкладки
        loadTabData(tabName);
    });
});

// Глобальное состояние приложения
const appState = {
    students: { data: [], sortCol: 'id', sortDir: 'asc' },
    courses: { data: [], sortCol: 'id', sortDir: 'asc' },
    teachers: { data: [], sortCol: 'id', sortDir: 'asc' },
    enrollments: { data: [], sortCol: 'id', sortDir: 'asc' }
};

// Хелпер для сортировки
function sortData(data, sortCol, sortDir) {
    return [...data].sort((a, b) => {
        let valA = a[sortCol];
        let valB = b[sortCol];

        // Обработка null/undefined
        if (valA === null || valA === undefined) valA = '';
        if (valB === null || valB === undefined) valB = '';

        // Проверка на числа
        if (typeof valA === 'number' && typeof valB === 'number') {
            return sortDir === 'asc' ? valA - valB : valB - valA;
        }

        // Строковое сравнение
        valA = String(valA).toLowerCase();
        valB = String(valB).toLowerCase();

        if (valA < valB) return sortDir === 'asc' ? -1 : 1;
        if (valA > valB) return sortDir === 'asc' ? 1 : -1;
        return 0;
    });
}

// Обработка клика по заголовку
function handleSort(entity, col) {
    const state = appState[entity];
    // Если кликнули по той же колонке
    if (state.sortCol === col) {
        // Переключаем направление
        state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
    } else {
        // Новая колонка - сортируем по возрастанию
        state.sortCol = col;
        state.sortDir = 'asc';
    }

    // Перерисовываем таблицу
    switch (entity) {
        case 'students': renderStudentsTable(); break;
        case 'courses': renderCoursesTable(); break;
        case 'teachers': renderTeachersTable(); break;
        case 'enrollments': renderEnrollmentsTable(); break;
    }

    // Обновляем иконки сортировки
    updateSortIcons(entity);
}

function updateSortIcons(entity) {
    // Сбрасываем все иконки в таблице
    const tableId = `${entity}-table`;
    const headers = document.querySelectorAll(`#${tableId} th`);
    headers.forEach(th => {
        th.classList.remove('sort-asc', 'sort-desc');
        // Добавляем класс, если это текущая колонка сортировки
        if (th.dataset.col === appState[entity].sortCol) {
            th.classList.add(appState[entity].sortDir === 'asc' ? 'sort-asc' : 'sort-desc');
        }
    });
}

// Загрузка данных для вкладки
function loadTabData(tabName) {
    switch (tabName) {
        case 'students':
            loadStudents();
            break;
        case 'courses':
            loadCourses();
            break;
        case 'teachers':
            loadTeachers();
            break;
        case 'enrollments':
            loadEnrollments();
            break;
        case 'calendar':
            loadCalendar();
            break;
    }
}

// ========== Работа со студентами ==========

async function loadStudents() {
    try {
        const response = await fetch('/api/students');
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || 'Ошибка загрузки студентов');
        }
        appState.students.data = await response.json();
        renderStudentsTable();
    } catch (error) {
        console.error('Ошибка загрузки студентов:', error);
        alert('Ошибка загрузки студентов: ' + error.message);
    }
}

function renderStudentsTable() {
    const { data, sortCol, sortDir } = appState.students;
    const sortedData = sortData(data, sortCol, sortDir);
    const tbody = document.getElementById('students-tbody');

    tbody.innerHTML = sortedData.map(student => `
        <tr>
            <td>${student.id}</td>
            <td>${student.name}</td>
            <td>${student.phone || '-'}</td>
            <td>${student.email || '-'}</td>
            <td>${student.telegram || '-'}</td>
            <td>${student.is_child ? 'Да' : 'Нет'}</td>
            <td class="${student.balance > 0 ? 'text-success' : 'text-danger font-bold'}">
                <span class="clickable-balance" onclick="showBalanceHistory(${student.id}, '${student.name}')">
                    ${student.balance ? student.balance.toFixed(2) : '0.00'} ₽
                </span>
            </td>
            <td>${student.notes || '-'}</td>
            <td>
                <button class="btn btn-edit" style="background:#4caf50;" onclick="showPaymentModal(${student.id}, '${student.name}')">₽</button>
                <button class="btn btn-edit" onclick="editStudent(${student.id})">Редактировать</button>
                <button class="btn btn-danger" onclick="deleteStudent(${student.id})">Удалить</button>
            </td>
        </tr>
    `).join('');

    updateSortIcons('students');
}

function showStudentModal(studentId = null) {
    const modal = document.getElementById('student-modal');
    const form = document.getElementById('student-form');
    const title = document.getElementById('student-modal-title');

    if (studentId) {
        title.textContent = 'Редактировать студента';
        loadStudentData(studentId);
    } else {
        title.textContent = 'Добавить студента';
        form.reset();
        document.getElementById('student-id').value = '';
        document.getElementById('student-is-child').checked = false;
        toggleParentFields();
    }

    modal.classList.add('active');
}

async function loadStudentData(studentId) {
    try {
        const response = await fetch(`/api/students/${studentId}`);
        const student = await response.json();

        document.getElementById('student-id').value = student.id;
        document.getElementById('student-name').value = student.name || '';
        document.getElementById('student-phone').value = student.phone || '';
        document.getElementById('student-email').value = student.email || '';
        document.getElementById('student-telegram').value = student.telegram || '';
        document.getElementById('student-is-child').checked = student.is_child || false;
        document.getElementById('student-parent-name').value = student.parent_name || '';
        document.getElementById('student-parent-phone').value = student.parent_phone || '';
        document.getElementById('student-parent-email').value = student.parent_email || '';
        document.getElementById('student-parent-telegram').value = student.parent_telegram || '';
        document.getElementById('student-notes').value = student.notes || '';

        toggleParentFields();
    } catch (error) {
        console.error('Ошибка загрузки студента:', error);
        alert('Ошибка загрузки данных студента');
    }
}

function toggleParentFields() {
    const isChild = document.getElementById('student-is-child').checked;
    const parentFields = document.getElementById('parent-fields');
    parentFields.style.display = isChild ? 'block' : 'none';
}

async function editStudent(studentId) {
    showStudentModal(studentId);
}

document.getElementById('student-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    const studentId = document.getElementById('student-id').value;
    const isChild = document.getElementById('student-is-child').checked;
    const data = {
        name: document.getElementById('student-name').value,
        phone: document.getElementById('student-phone').value,
        email: document.getElementById('student-email').value,
        telegram: document.getElementById('student-telegram').value,
        is_child: isChild,
        parent_name: isChild ? document.getElementById('student-parent-name').value : null,
        parent_phone: isChild ? document.getElementById('student-parent-phone').value : null,
        parent_email: isChild ? document.getElementById('student-parent-email').value : null,
        parent_telegram: isChild ? document.getElementById('student-parent-telegram').value : null,
        notes: document.getElementById('student-notes').value
    };

    try {
        const url = studentId ? `/api/students/${studentId}` : '/api/students';
        const method = studentId ? 'PUT' : 'POST';

        const response = await fetch(url, {
            method: method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        if (response.ok) {
            closeModal('student-modal');
            loadStudents();
        } else {
            const errorData = await response.json();
            alert('Ошибка сохранения студента: ' + (errorData.error || 'Неизвестная ошибка'));
        }
    } catch (error) {
        console.error('Ошибка:', error);
        alert('Ошибка сохранения студента: ' + error.message);
    }
});

async function deleteStudent(studentId) {
    if (!confirm('Вы уверены, что хотите удалить этого студента?')) return;

    try {
        const response = await fetch(`/api/students/${studentId}`, { method: 'DELETE' });
        if (response.ok) {
            loadStudents();
        } else {
            alert('Ошибка удаления студента');
        }
    } catch (error) {
        console.error('Ошибка:', error);
        alert('Ошибка удаления студента');
    }
}

// ========== Платежи и История ==========

let currentHistoryStudentId = null; // Для обновления истории после платежа

async function showBalanceHistory(studentId, studentName) {
    currentHistoryStudentId = studentId;
    const modal = document.getElementById('balance-history-modal');
    const tbody = document.getElementById('balance-history-body');
    const title = document.getElementById('history-modal-title');
    const addPaymentBtn = document.getElementById('btn-add-payment-history');

    title.textContent = `История: ${studentName}`;
    tbody.innerHTML = '<tr><td colspan="3">Загрузка...</td></tr>';

    // Настраиваем кнопку "Внести платеж" в модалки истории
    addPaymentBtn.onclick = () => {
        closeModal('balance-history-modal'); // Закрываем историю
        showPaymentModal(studentId, studentName);
    };

    modal.classList.add('active');

    try {
        const response = await fetch(`/api/students/${studentId}/transactions`);
        const transactions = await response.json();

        if (transactions.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5">Нет операций</td></tr>';
        } else {
            tbody.innerHTML = transactions.map(t => `
                <tr>
                    <td>${formatIsoToDisplay(t.transaction_date)}</td>
                    <td>${t.reason || 'Внесён платёж'}</td>
                    <td class="${t.amount > 0 ? 'text-success' : 'text-danger'} font-bold">
                        ${t.amount > 0 ? '+' : ''}${t.amount.toFixed(2)} ₽
                    </td>
                    <td>${t.notes || '-'}</td>
                    <td>
                        <button class="btn btn-danger" style="padding: 2px 6px; font-size: 12px;" onclick="deleteTransaction(${t.id}, ${studentId})">Удалить</button>
                    </td>
                </tr>
            `).join('');
        }
    } catch (error) {
        console.error('Ошибка загрузки истории:', error);
        tbody.innerHTML = '<tr><td colspan="5" class="text-danger">Ошибка загрузки</td></tr>';
    }
}

async function deleteTransaction(transactionId, studentId) {
    if (!confirm('Вы уверены? Это действие отменит операцию и изменит баланс студента.')) return;

    try {
        const response = await fetch(`/api/transactions/${transactionId}`, { method: 'DELETE' });
        if (response.ok) {
            // Обновляем историю и общий список
            const currentName = document.getElementById('history-modal-title').textContent.replace('История: ', '');
            showBalanceHistory(studentId, currentName);
            loadStudents();
        } else {
            alert('Ошибка удаления транзакции');
        }
    } catch (error) {
        console.error('Ошибка:', error);
        alert('Ошибка удаления транзакции');
    }
}

function showPaymentModal(studentId, studentName) {
    const modal = document.getElementById('payment-modal');
    const form = document.getElementById('payment-form');

    document.getElementById('payment-student-id').value = studentId;
    document.getElementById('payment-student-name').textContent = `Студент: ${studentName}`;
    document.getElementById('payment-reason').value = 'Внесён платёж';
    document.getElementById('payment-amount').value = '';
    document.getElementById('payment-date').value = new Date().toISOString().split('T')[0];
    document.getElementById('payment-notes').value = '';

    modal.classList.add('active');
}

document.getElementById('payment-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    const studentId = document.getElementById('payment-student-id').value;
    const data = {
        amount: document.getElementById('payment-amount').value,
        transaction_date: document.getElementById('payment-date').value,
        reason: document.getElementById('payment-reason').value,
        notes: document.getElementById('payment-notes').value
    };

    try {
        const response = await fetch(`/api/students/${studentId}/transactions`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        if (response.ok) {
            closeModal('payment-modal');
            loadStudents(); // Обновляем общий список

            // Если открыто окно истории для этого студента, обновляем его
            if (currentHistoryStudentId == studentId && document.getElementById('balance-history-modal').classList.contains('active')) {
                // Имя уже есть в заголовке, но для простоты передадим '' так как оно не изменится
                const currentName = document.getElementById('history-modal-title').textContent.replace('История: ', '');
                showBalanceHistory(studentId, currentName);
            }
        } else {
            const error = await response.json();
            alert(error.error || 'Ошибка сохранения платежа');
        }
    } catch (error) {
        console.error('Ошибка:', error);
        alert('Ошибка сохранения платежа');
    }
});

// ========== Работа с курсами ==========

async function loadCourses() {
    try {
        const response = await fetch('/api/courses');
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || 'Ошибка загрузки курсов');
        }
        appState.courses.data = await response.json();
        renderCoursesTable();
    } catch (error) {
        console.error('Ошибка загрузки курсов:', error);
        alert('Ошибка загрузки курсов: ' + error.message);
    }
}

function renderCoursesTable() {
    const { data, sortCol, sortDir } = appState.courses;
    const sortedData = sortData(data, sortCol, sortDir);
    const tbody = document.getElementById('courses-tbody');

    tbody.innerHTML = sortedData.map(course => `
        <tr>
            <td>${course.id}</td>
            <td><strong>${course.title}</strong></td>
            <td>${course.course_type || '-'}</td>
            <td>${course.duration_type === 'ongoing' ? 'Длящийся' : 'Одноразовый'}</td>
            <td>${course.teacher_name || '-'}</td>
            <td>${course.duration_hours || '-'}</td>
            <td>${course.price ? course.price + ' ₽' : '-'}</td>
            <td>${course.current_students || 0} / ${course.max_students || '-'}</td>
            <td>
                <button class="btn btn-edit" onclick="editCourse(${course.id})">Редактировать</button>
                <button class="btn btn-danger" onclick="deleteCourse(${course.id})">Удалить</button>
            </td>
        </tr>
    `).join('');

    updateSortIcons('courses');
}


async function showCourseModal(courseId = null) {
    const modal = document.getElementById('course-modal');
    const form = document.getElementById('course-form');
    const title = document.getElementById('course-modal-title');

    // Загружаем список преподавателей
    await loadTeachersForSelect();

    if (courseId) {
        title.textContent = 'Редактировать курс';
        loadCourseData(courseId);
    } else {
        title.textContent = 'Создать курс';
        form.reset();
        document.getElementById('course-id').value = '';
    }

    modal.classList.add('active');
}

async function loadTeachersForSelect() {
    try {
        const response = await fetch('/api/teachers');
        const teachers = await response.json();
        const select = document.getElementById('course-teacher-id');
        select.innerHTML = '<option value="">Выберите преподавателя</option>' +
            teachers.map(t => `<option value="${t.id}">${t.name}</option>`).join('');
    } catch (error) {
        console.error('Ошибка загрузки преподавателей:', error);
    }
}

async function loadCourseData(courseId) {
    try {
        const response = await fetch(`/api/courses/${courseId}`);
        const course = await response.json();

        document.getElementById('course-id').value = course.id;
        document.getElementById('course-title').value = course.title || '';
        document.getElementById('course-description').value = course.description || '';
        document.getElementById('course-type').value = course.course_type || '';
        document.getElementById('course-duration-type').value = course.duration_type || 'ongoing';
        document.getElementById('course-teacher-id').value = course.teacher_id || '';
        document.getElementById('course-duration').value = course.duration_hours || '';
        document.getElementById('course-price').value = course.price || '';
        document.getElementById('course-max-students').value = course.max_students || '';
        document.getElementById('course-start-date').value = course.start_date || '';
        document.getElementById('course-end-date').value = course.end_date || '';
    } catch (error) {
        console.error('Ошибка загрузки курса:', error);
        alert('Ошибка загрузки данных курса');
    }
}

async function editCourse(courseId) {
    showCourseModal(courseId);
}

document.getElementById('course-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    const courseId = document.getElementById('course-id').value;
    const teacherId = document.getElementById('course-teacher-id').value;
    const data = {
        title: document.getElementById('course-title').value,
        description: document.getElementById('course-description').value,
        course_type: document.getElementById('course-type').value || null,
        duration_type: document.getElementById('course-duration-type').value,
        teacher_id: teacherId ? parseInt(teacherId) : null,
        duration_hours: document.getElementById('course-duration').value || null,
        price: document.getElementById('course-price').value || null,
        max_students: document.getElementById('course-max-students').value || null,
        start_date: document.getElementById('course-start-date').value || null,
        end_date: document.getElementById('course-end-date').value || null
    };

    try {
        const url = courseId ? `/api/courses/${courseId}` : '/api/courses';
        const method = courseId ? 'PUT' : 'POST';

        const response = await fetch(url, {
            method: method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        if (response.ok) {
            closeModal('course-modal');
            loadCourses();
        } else {
            const errorData = await response.json();
            alert('Ошибка сохранения курса: ' + (errorData.error || 'Неизвестная ошибка'));
        }
    } catch (error) {
        console.error('Ошибка:', error);
        alert('Ошибка сохранения курса: ' + error.message);
    }
});

async function deleteCourse(courseId) {
    if (!confirm('Вы уверены, что хотите удалить этот курс?')) return;

    try {
        const response = await fetch(`/api/courses/${courseId}`, { method: 'DELETE' });
        if (response.ok) {
            loadCourses();
        } else {
            alert('Ошибка удаления курса');
        }
    } catch (error) {
        console.error('Ошибка:', error);
        alert('Ошибка удаления курса');
    }
}

// ========== Работа с записями ==========

async function loadEnrollments() {
    try {
        const response = await fetch('/api/enrollments');
        appState.enrollments.data = await response.json();
        renderEnrollmentsTable();


        function renderEnrollmentsTable() {
            const { data, sortCol, sortDir } = appState.enrollments;
            const sortedData = sortData(data, sortCol, sortDir);
            const tbody = document.getElementById('enrollments-tbody');

            tbody.innerHTML = sortedData.map(enrollment => `
        <tr>
            <td>${enrollment.id}</td>
            <td>${enrollment.student_name}</td>
            <td>${enrollment.course_title}</td>
            <td><span class="status-badge status-${enrollment.status}">${getStatusText(enrollment.status)}</span></td>
            <td><span class="status-badge payment-${enrollment.payment_status}">${getPaymentText(enrollment.payment_status)}</span></td>
            <td>${enrollment.enrolled_at ? new Date(enrollment.enrolled_at).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '-'}</td>
            <td>
                <button class="btn btn-edit" onclick="editEnrollment(${enrollment.id})">Редактировать</button>
                <button class="btn btn-danger" onclick="deleteEnrollment(${enrollment.id})">Удалить</button>
            </td>
        </tr>
    `).join('');

            updateSortIcons('enrollments');
        }
    } catch (error) {
        console.error('Ошибка загрузки записей:', error);
        alert('Ошибка загрузки записей');
    }
}

function getStatusText(status) {
    const statuses = {
        'active': 'Активна',
        'completed': 'Завершена',
        'cancelled': 'Отменена'
    };
    return statuses[status] || status;
}

function getPaymentText(status) {
    const statuses = {
        'pending': 'Ожидает',
        'paid': 'Оплачено',
        'partial': 'Частично'
    };
    return statuses[status] || status;
}

async function showEnrollmentModal(enrollmentId = null) {
    const modal = document.getElementById('enrollment-modal');
    const form = document.getElementById('enrollment-form');
    const title = document.getElementById('enrollment-modal-title');

    // Загружаем списки студентов и курсов
    await loadStudentsForSelect();
    await loadCoursesForSelect();

    if (enrollmentId) {
        title.textContent = 'Редактировать запись';
        loadEnrollmentData(enrollmentId);
    } else {
        title.textContent = 'Новая запись';
        form.reset();
        document.getElementById('enrollment-id').value = '';
    }

    modal.classList.add('active');
}

async function loadStudentsForSelect() {
    try {
        const response = await fetch('/api/students');
        const students = await response.json();
        const select = document.getElementById('enrollment-student-id');
        select.innerHTML = '<option value="">Выберите студента</option>' +
            students.map(s => `<option value="${s.id}">${s.name}</option>`).join('');
    } catch (error) {
        console.error('Ошибка загрузки студентов:', error);
    }
}

async function loadCoursesForSelect() {
    try {
        const response = await fetch('/api/courses');
        const courses = await response.json();
        const select = document.getElementById('enrollment-course-id');
        select.innerHTML = '<option value="">Выберите курс</option>' +
            courses.map(c => `<option value="${c.id}">${c.title}</option>`).join('');
    } catch (error) {
        console.error('Ошибка загрузки курсов:', error);
    }
}

async function loadEnrollmentData(enrollmentId) {
    try {
        const response = await fetch(`/api/enrollments/${enrollmentId}`);
        const enrollment = await response.json();

        document.getElementById('enrollment-id').value = enrollment.id;
        document.getElementById('enrollment-student-id').value = enrollment.student_id;
        document.getElementById('enrollment-course-id').value = enrollment.course_id;
        document.getElementById('enrollment-status').value = enrollment.status;
        document.getElementById('enrollment-payment-status').value = enrollment.payment_status;
        document.getElementById('enrollment-notes').value = enrollment.notes || '';
    } catch (error) {
        console.error('Ошибка загрузки записи:', error);
        alert('Ошибка загрузки данных записи');
    }
}

async function editEnrollment(enrollmentId) {
    showEnrollmentModal(enrollmentId);
}

document.getElementById('enrollment-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    const enrollmentId = document.getElementById('enrollment-id').value;
    const data = {
        student_id: parseInt(document.getElementById('enrollment-student-id').value),
        course_id: parseInt(document.getElementById('enrollment-course-id').value),
        status: document.getElementById('enrollment-status').value,
        payment_status: document.getElementById('enrollment-payment-status').value,
        notes: document.getElementById('enrollment-notes').value
    };

    try {
        const url = enrollmentId ? `/api/enrollments/${enrollmentId}` : '/api/enrollments';
        const method = enrollmentId ? 'PUT' : 'POST';

        const response = await fetch(url, {
            method: method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        if (response.ok) {
            closeModal('enrollment-modal');
            loadEnrollments();
        } else {
            const error = await response.json();
            alert(error.error || 'Ошибка сохранения записи');
        }
    } catch (error) {
        console.error('Ошибка:', error);
        alert('Ошибка сохранения записи');
    }
});

async function deleteEnrollment(enrollmentId) {
    if (!confirm('Вы уверены, что хотите удалить эту запись?')) return;

    try {
        const response = await fetch(`/api/enrollments/${enrollmentId}`, { method: 'DELETE' });
        if (response.ok) {
            loadEnrollments();
        } else {
            alert('Ошибка удаления записи');
        }
    } catch (error) {
        console.error('Ошибка:', error);
        alert('Ошибка удаления записи');
    }
}

// ========== Работа с преподавателями ==========

async function loadTeachers() {
    try {
        const response = await fetch('/api/teachers');
        appState.teachers.data = await response.json();
        renderTeachersTable();


        function renderTeachersTable() {
            const { data, sortCol, sortDir } = appState.teachers;
            const sortedData = sortData(data, sortCol, sortDir);
            const tbody = document.getElementById('teachers-tbody');

            tbody.innerHTML = sortedData.map(teacher => `
        <tr>
            <td>${teacher.id}</td>
            <td>${teacher.name}</td>
            <td>${teacher.phone || '-'}</td>
            <td>${teacher.email || '-'}</td>
            <td>${teacher.telegram || '-'}</td>
            <td>
                <button class="btn btn-edit" onclick="editTeacher(${teacher.id})">Редактировать</button>
                <button class="btn btn-danger" onclick="deleteTeacher(${teacher.id})">Удалить</button>
            </td>
        </tr>
    `).join('');

            updateSortIcons('teachers');
        }
    } catch (error) {
        console.error('Ошибка загрузки преподавателей:', error);
        alert('Ошибка загрузки преподавателей');
    }
}

function showTeacherModal(teacherId = null) {
    const modal = document.getElementById('teacher-modal');
    const form = document.getElementById('teacher-form');
    const title = document.getElementById('teacher-modal-title');

    if (teacherId) {
        title.textContent = 'Редактировать преподавателя';
        loadTeacherData(teacherId);
    } else {
        title.textContent = 'Добавить преподавателя';
        form.reset();
        document.getElementById('teacher-id').value = '';
    }

    modal.classList.add('active');
}

async function loadTeacherData(teacherId) {
    try {
        const response = await fetch(`/api/teachers/${teacherId}`);
        const teacher = await response.json();

        document.getElementById('teacher-id').value = teacher.id;
        document.getElementById('teacher-name').value = teacher.name || '';
        document.getElementById('teacher-phone').value = teacher.phone || '';
        document.getElementById('teacher-email').value = teacher.email || '';
        document.getElementById('teacher-telegram').value = teacher.telegram || '';
    } catch (error) {
        console.error('Ошибка загрузки преподавателя:', error);
        alert('Ошибка загрузки данных преподавателя');
    }
}

async function editTeacher(teacherId) {
    showTeacherModal(teacherId);
}

document.getElementById('teacher-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    const teacherId = document.getElementById('teacher-id').value;
    const data = {
        name: document.getElementById('teacher-name').value,
        phone: document.getElementById('teacher-phone').value,
        email: document.getElementById('teacher-email').value,
        telegram: document.getElementById('teacher-telegram').value
    };

    try {
        const url = teacherId ? `/api/teachers/${teacherId}` : '/api/teachers';
        const method = teacherId ? 'PUT' : 'POST';

        const response = await fetch(url, {
            method: method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        if (response.ok) {
            closeModal('teacher-modal');
            loadTeachers();
        } else {
            alert('Ошибка сохранения преподавателя');
        }
    } catch (error) {
        console.error('Ошибка:', error);
        alert('Ошибка сохранения преподавателя');
    }
});

async function deleteTeacher(teacherId) {
    if (!confirm('Вы уверены, что хотите удалить этого преподавателя?')) return;

    try {
        const response = await fetch(`/api/teachers/${teacherId}`, { method: 'DELETE' });
        if (response.ok) {
            loadTeachers();
        } else {
            alert('Ошибка удаления преподавателя');
        }
    } catch (error) {
        console.error('Ошибка:', error);
        alert('Ошибка удаления преподавателя');
    }
}

// ========== Календарь занятий ==========

let currentWeekStart = new Date();
currentWeekStart.setDate(currentWeekStart.getDate() - currentWeekStart.getDay() + 1); // Понедельник

// Helper functions for date formatting
function formatIsoToDisplay(isoDate) {
    if (!isoDate) return '';
    // YYYY-MM-DD -> DD.MM.YY
    const [year, month, day] = isoDate.split('-');
    return `${day}.${month}.${year.slice(2)}`;
}

function formatDisplayToIso(displayDate) {
    if (!displayDate) return null;
    // DD.MM.YY -> YYYY-MM-DD
    const parts = displayDate.split('.');
    if (parts.length !== 3) return null;
    const [day, month, year] = parts;
    return `20${year}-${month}-${day}`;
}


async function loadCalendar() {
    const weekEnd = new Date(currentWeekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);

    const startDate = currentWeekStart.toISOString().split('T')[0];
    const endDate = weekEnd.toISOString().split('T')[0];

    try {
        const response = await fetch(`/api/lessons?start_date=${startDate}&end_date=${endDate}`);
        const lessons = await response.json();

        renderCalendar(lessons);
    } catch (error) {
        console.error('Ошибка загрузки календаря:', error);
        alert('Ошибка загрузки календаря');
    }
}

function renderCalendar(lessons) {
    const container = document.getElementById('calendar-container');
    const days = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
    const hours = [];
    for (let h = 8; h <= 22; h++) {
        hours.push(h);
    }

    // Создаем структуру календаря
    let html = '<div class="calendar-week-header">';
    html += '<div class="calendar-time-col"></div>';

    const weekDates = [];
    for (let i = 0; i < 7; i++) {
        const date = new Date(currentWeekStart);
        date.setDate(date.getDate() + i);
        weekDates.push(date);
        const dateStr = date.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit' });
        html += `<div class="calendar-day-header">${days[i]}<br>${dateStr}</div>`;
    }
    html += '</div>';

    // Создаем ячейки для каждого часа
    hours.forEach(hour => {
        html += '<div class="calendar-hour-row">';
        html += `<div class="calendar-time-cell">${hour.toString().padStart(2, '0')}:00</div>`;

        weekDates.forEach((date, dayIndex) => {
            const dateStr = date.toISOString().split('T')[0];

            // Фильтруем уроки, которые начинаются в этот час
            const hourLessons = lessons.filter(l => {
                const lessonDate = l.lesson_date.split('T')[0];
                const lessonHour = parseInt(l.start_time.split(':')[0]);
                return lessonDate === dateStr && lessonHour === hour;
            });

            html += `<div class="calendar-cell" data-date="${dateStr}" data-hour="${hour}" onclick="showLessonModal(null, '${dateStr}', '${hour.toString().padStart(2, '0')}:00')">`;

            hourLessons.forEach(lesson => {
                // Расчет позиционирования
                const [startH, startM] = lesson.start_time.split(':').map(Number);
                const [endH, endM] = lesson.end_time.split(':').map(Number);

                // Смещение сверху: минуты начала * 1px (так как высота часа 60px)
                const topOffset = startM;

                // Длительность в минутах
                let durationMinutes = (endH * 60 + endM) - (startH * 60 + startM);
                if (durationMinutes < 15) durationMinutes = 15; // Мин. высота для кликабельности

                const colorStyle = lesson.color ? `background: ${lesson.color}` : '';
                const style = `top: ${topOffset}px; height: ${durationMinutes}px; ${colorStyle}`;

                html += `<div class="calendar-lesson" style="${style}" onclick="event.stopPropagation(); editLesson(${lesson.id})" title="${lesson.course_title}">`;
                html += `${lesson.start_time} - ${lesson.end_time} ${lesson.course_title}`;
                html += `</div>`;
            });
            html += `</div>`;
        });

        html += '</div>';
    });

    container.innerHTML = html;
}

function prevWeek() {
    currentWeekStart.setDate(currentWeekStart.getDate() - 7);
    loadCalendar();
}

function nextWeek() {
    currentWeekStart.setDate(currentWeekStart.getDate() + 7);
    loadCalendar();
}

// Палитра цветов
const LESSON_COLORS = [
    '#ef4444', '#f97316', '#f59e0b', '#eab308',
    '#84cc16', '#22c55e', '#10b981', '#14b8a6',
    '#06b6d4', '#0ea5e9', '#3b82f6', '#6366f1',
    '#8b5cf6', '#a855f7', '#d946ef', '#ec4899'
];

function renderColorPalette(selectedColor = '#667eea') {
    const container = document.getElementById('lesson-color-palette');
    const input = document.getElementById('lesson-color');

    // Устанавливаем текущее значение или дефолтное
    if (!selectedColor) selectedColor = '#667eea';
    input.value = selectedColor;

    container.innerHTML = LESSON_COLORS.map(color => `
        <div class="color-option ${color === selectedColor ? 'selected' : ''}" 
             style="background-color: ${color}"
             onclick="selectLessonColor('${color}')">
        </div>
    `).join('');
}

function selectLessonColor(color) {
    document.getElementById('lesson-color').value = color;
    // Обновляем визуальное выделение
    document.querySelectorAll('.color-option').forEach(opt => {
        opt.classList.toggle('selected', opt.style.backgroundColor === hexToRgb(color) || opt.style.backgroundColor === color);
    });
}
// Хелпер для сравнения цветов (браузер может возвращать rgb)
function hexToRgb(hex) {
    // Простая заглушка, в реальности браузер может вернуть 'rgb(r, g, b)'
    // Для простоты будем перерисовывать палитру
    renderColorPalette(hex);
}


async function showLessonModal(lessonId = null, presetDate = null, presetTime = null) {
    const modal = document.getElementById('lesson-modal');
    const form = document.getElementById('lesson-form');
    const title = document.getElementById('lesson-modal-title');
    const deleteBtn = document.getElementById('btn-delete-lesson');

    // Загружаем список курсов
    await loadCoursesForLessonSelect();

    if (lessonId) {
        title.textContent = 'О занятии';
        deleteBtn.style.display = 'block'; // Показываем кнопку удаления
        loadLessonData(lessonId);
    } else {
        title.textContent = 'Добавить занятие';
        deleteBtn.style.display = 'none'; // Скрываем кнопку удаления
        form.reset();
        document.getElementById('lesson-id').value = '';
        renderColorPalette('#667eea'); // Дефолтный цвет
        document.getElementById('lesson-completed').checked = false;
        document.getElementById('lesson-attendance-section').style.display = 'none';
        document.getElementById('lesson-students-list').innerHTML = '';

        if (presetDate) {
            document.getElementById('lesson-date').value = formatIsoToDisplay(presetDate);
        }
        if (presetTime) {
            document.getElementById('lesson-start-time').value = presetTime;
            const [hours, minutes] = presetTime.split(':');
            const endTime = `${(parseInt(hours) + 1).toString().padStart(2, '0')}:${minutes}`;
            document.getElementById('lesson-end-time').value = endTime;
        }
    }

    modal.classList.add('active');
}

async function loadCoursesForLessonSelect() {
    try {
        const response = await fetch('/api/courses');
        const courses = await response.json();
        const select = document.getElementById('lesson-course-id');
        select.innerHTML = '<option value="">Выберите курс</option>' +
            courses.map(c => `<option value="${c.id}">${c.title}</option>`).join('');
    } catch (error) {
        console.error('Ошибка загрузки курсов:', error);
    }
}

async function loadLessonData(lessonId) {
    try {
        const response = await fetch(`/api/lessons/${lessonId}`);
        const lesson = await response.json();

        document.getElementById('lesson-id').value = lesson.id;
        document.getElementById('lesson-course-id').value = lesson.course_id;
        document.getElementById('lesson-date').value = formatIsoToDisplay(lesson.lesson_date);
        document.getElementById('lesson-start-time').value = lesson.start_time;
        document.getElementById('lesson-end-time').value = lesson.end_time;
        document.getElementById('lesson-notes').value = lesson.notes || '';
        document.getElementById('lesson-completed').checked = lesson.completed;
        document.getElementById('lesson-completed').dataset.originalState = lesson.completed; // Сохраняем исходное состояние
        document.getElementById('lesson-course-price').value = lesson.course_price || 0;
        renderColorPalette(lesson.color);

        // Рендер посещаемости
        const attendanceSection = document.getElementById('lesson-attendance-section');
        const studentsList = document.getElementById('lesson-students-list');

        if (lesson.students && lesson.students.length > 0) {
            attendanceSection.style.display = 'block';
            studentsList.innerHTML = lesson.students.map(s => `
                <tr>
                    <td>${s.name}</td>
                    <td class="${s.balance > 0 ? 'text-success' : 'text-danger font-bold'}">
                        ${s.balance ? s.balance.toFixed(2) : '0.00'} ₽
                    </td>
                    <td style="text-align: center;">
                        <input type="checkbox" class="attendance-check" value="${s.id}" ${s.is_present ? 'checked' : ''}>
                    </td>
                </tr>
            `).join('');
        } else {
            attendanceSection.style.display = 'none';
            studentsList.innerHTML = '';
        }

    } catch (error) {
        console.error('Ошибка загрузки занятия:', error);
        alert('Ошибка загрузки данных занятия');
    }
}

document.getElementById('lesson-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    const lessonId = document.getElementById('lesson-id').value;
    const completedCheckbox = document.getElementById('lesson-completed');
    const isCompleted = completedCheckbox.checked;
    const wasCompleted = completedCheckbox.dataset.originalState === 'true';
    const coursePrice = parseFloat(document.getElementById('lesson-course-price').value) || 0;

    // Проверка на отрицательный баланс при проведении урока
    if (isCompleted && !wasCompleted && coursePrice > 0) {
        const negativeStudents = [];
        document.querySelectorAll('.attendance-check:checked').forEach(cb => {
            const row = cb.closest('tr');
            // Парсим баланс из текста (удаляем валюту и пробелы)
            const balanceText = row.querySelector('td:nth-child(2)').textContent.replace('₽', '').trim();
            const currentBalance = parseFloat(balanceText) || 0;

            if (currentBalance - coursePrice < 0) {
                const studentName = row.querySelector('td:first-child').textContent;
                negativeStudents.push(studentName);
            }
        });

        if (negativeStudents.length > 0) {
            const message = `Внимание! Баланс следующих студентов уйдет в минус:\n\n${negativeStudents.join('\n')}\n\nПродолжить?`;
            if (!confirm(message)) {
                return; // Отмена сохранения
            }
        }
    }

    // Собираем посещаемость
    const attendance = [];
    document.querySelectorAll('.attendance-check:checked').forEach(cb => {
        attendance.push(parseInt(cb.value));
    });

    const data = {
        course_id: parseInt(document.getElementById('lesson-course-id').value),
        lesson_date: formatDisplayToIso(document.getElementById('lesson-date').value),
        start_time: document.getElementById('lesson-start-time').value,
        end_time: document.getElementById('lesson-end-time').value,
        notes: document.getElementById('lesson-notes').value,
        color: document.getElementById('lesson-color').value,
        completed: document.getElementById('lesson-completed').checked,
        attendance: attendance
    };

    try {
        const url = lessonId ? `/api/lessons/${lessonId}` : '/api/lessons';
        const method = lessonId ? 'PUT' : 'POST';

        const response = await fetch(url, {
            method: method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        if (response.ok) {
            closeModal('lesson-modal');
            loadCalendar();
        } else {
            const error = await response.json();
            alert(error.error || 'Ошибка сохранения занятия');
        }
    } catch (error) {
        console.error('Ошибка:', error);
        alert('Ошибка сохранения занятия');
    }
});

async function editLesson(lessonId) {
    showLessonModal(lessonId);
}



async function deleteLesson(lessonId) {
    // Если ID не передан, берем из скрытого поля формы (при удалении из модалки)
    if (!lessonId) {
        lessonId = document.getElementById('lesson-id').value;
    }

    if (!lessonId) return;

    if (!confirm('Вы уверены, что хотите удалить это занятие?')) return;

    try {
        const response = await fetch(`/api/lessons/${lessonId}`, { method: 'DELETE' });
        if (response.ok) {
            closeModal('lesson-modal'); // Закрываем модалку если удалили оттуда
            loadCalendar();
        } else {
            alert('Ошибка удаления занятия');
        }
    } catch (error) {
        console.error('Ошибка:', error);
        alert('Ошибка удаления занятия');
    }
}

// ========== Утилиты ==========

function closeModal(modalId) {
    document.getElementById(modalId).classList.remove('active');
}

// Закрытие модального окна при клике вне его
window.onclick = function (event) {
    if (event.target.classList.contains('modal')) {
        event.target.classList.remove('active');
    }
}

// Загрузка данных при загрузке страницы
document.addEventListener('DOMContentLoaded', () => {
    loadStudents();

    // Инициализация масок телефонов
    document.querySelectorAll('.phone-input').forEach(setupPhoneMask);

    // Observer для динамических полей (в модалках)
    const observer = new MutationObserver((mutations) => {
        mutations.forEach((mutation) => {
            mutation.addedNodes.forEach((node) => {
                if (node.nodeType === 1) {
                    if (node.classList.contains('phone-input')) {
                        setupPhoneMask(node);
                    }
                    node.querySelectorAll('.phone-input').forEach(setupPhoneMask);
                }
            });
        });
    });

    observer.observe(document.body, { childList: true, subtree: true });
});

// ========== Ввод телефона ==========

function setupPhoneMask(input) {
    if (!input) return;

    const matrix = "+7 (___) ___-__-__";
    const formGroup = input.closest('.form-group');

    // Звуковой сигнал ошибки (Web Audio API)
    function beep() {
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(440, ctx.currentTime);
            gain.gain.setValueAtTime(0.1, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.1);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.1);
        } catch (e) { console.warn("Audio signal failed", e); }
    }

    function setError(isError) {
        if (formGroup) {
            if (isError) {
                formGroup.classList.add('error');
            } else {
                formGroup.classList.remove('error');
            }
        }
    }

    function setCursorPosition(pos, elem) {
        if (elem.setSelectionRange) {
            elem.focus();
            elem.setSelectionRange(pos, pos);
        }
    }

    function formatValue(val, isPaste = false) {
        let i = 0;
        let rawDigits = val.replace(/\D/g, "");
        let hadError = false;

        // Проверяем наличие не-цифр в исходном вводе (кроме системных символов маски)
        // Но при вставке мы просто чистим всё лишнее. Ошибкой считаем если результат чистки изменил состав цифр
        if (!isPaste && /[^\d+()\s-]/.test(val)) {
            hadError = true;
        }

        let digits = rawDigits;

        // Убираем ведущие 7 или 8
        if (digits.length > 0 && (digits[0] === '7' || digits[0] === '8')) {
            digits = digits.substring(1);
        }

        // Убираем всё, пока первая цифра не станет 4 или 9
        const originalDigitsCount = digits.length;
        while (digits.length > 0 && digits[0] !== '4' && digits[0] !== '9') {
            digits = digits.substring(1);
            hadError = true;
        }

        if (hadError) {
            beep();
            setError(true);
        } else {
            setError(false);
        }

        return matrix.replace(/[+()_\s-]/g, function (a) {
            if (a === "+") return "+";
            if (a === "7") return "7";
            if (/[_\d]/.test(a)) {
                return i < digits.length ? digits.charAt(i++) : "_";
            }
            return a;
        });
    }

    function handleInput(e) {
        let val = e.target.value;
        // Если это была вставка, помечаем для formatValue
        let isPasted = e.inputType === 'insertFromPaste';
        let formatted = formatValue(val, isPasted);
        e.target.value = formatted;

        // Умное позиционирование курсора
        // Получаем "чистые" цифры полезной нагрузки (те что вставились в маску)
        let digitsForPos = val.replace(/\D/g, "");
        if (digitsForPos.length > 0 && (digitsForPos[0] === '7' || digitsForPos[0] === '8')) {
            digitsForPos = digitsForPos.substring(1);
        }
        while (digitsForPos.length > 0 && digitsForPos[0] !== '4' && digitsForPos[0] !== '9') {
            digitsForPos = digitsForPos.substring(1);
        }

        let pos = 4; // Начало после "+7 ("
        let count = 0;
        let targetCount = Math.min(digitsForPos.length, 10);

        for (let j = 4; j < matrix.length; j++) {
            if (matrix[j] === '_') {
                if (count < targetCount) {
                    count++;
                    pos = j + 1;
                } else {
                    break;
                }
            } else {
                pos = j + 1;
            }
        }
        // Корректируем позицию чтобы не залипать на дефисах
        if (pos === 8) pos = 9; // После )
        if (pos === 9) pos = 10; // После пробела
        if (pos === 13) pos = 14; // После первого -
        if (pos === 16) pos = 17; // После второго -

        setCursorPosition(pos, e.target);
    }

    input.addEventListener("input", handleInput);

    input.addEventListener("focus", (e) => {
        if (!e.target.value) {
            e.target.value = matrix;
        }
        setTimeout(() => {
            // Позиция первого _
            let firstUnderscore = e.target.value.indexOf("_");
            setCursorPosition(firstUnderscore !== -1 ? firstUnderscore : e.target.value.length, e.target);
        }, 0);
    });

    input.addEventListener("click", (e) => {
        let firstUnderscore = e.target.value.indexOf("_");
        let currentPos = e.target.selectionStart;
        if (firstUnderscore !== -1 && currentPos > firstUnderscore) {
            setCursorPosition(firstUnderscore, e.target);
        }
    });

    input.addEventListener("blur", (e) => {
        if (e.target.value === matrix) {
            e.target.value = "";
        }
        setError(false); // Сбрасываем ошибку при выходе
    });

    input.addEventListener("keydown", (e) => {
        // Разрешаем полное удаление если выделено всё поле
        if (e.target.selectionStart === 0 && e.target.selectionEnd === e.target.value.length) {
            return;
        }
        // Запрещаем удаление префикса +7
        if (e.target.selectionStart < 4 && (e.keyCode === 8 || e.keyCode === 46)) {
            e.preventDefault();
        }
    });
}
