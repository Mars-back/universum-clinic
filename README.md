# Universum Clinic

API для обліку пацієнтів, лікарів та прийомів.

Застосунок працює у двох режимах: прототип на масивах JavaScript та SQLite.
У режимі SQLite дані зберігаються у файлі data/clinic.db.

## Запуск

Потрібен Node.js 22 (від 22.13.0) або 24.

```powershell
npm.cmd ci
npm.cmd start
```

Сервер: http://127.0.0.1:3000.

Запуск прототипу без БД:

```powershell
npm.cmd run start:prototype
```

Прототип: http://127.0.0.1:3001.
Після його перезапуску дані повертаються до початкового стану.

## Структура

routes → controllers → services → repositories → database.

У container.js підключається потрібний repository.
Для прототипу використовуються масиви, для звичайного запуску — SQLite.

## Таблиці

| Таблиця             | Призначення                                        |
| ------------------- | -------------------------------------------------- |
| patients            | Пацієнти                                           |
| doctors             | Лікарі                                             |
| appointments        | Прийоми                                            |
| idempotency_records | Збереження ключів та результатів повторних запитів |

## API

| Метод | Адреса            | Дія                |
| ----- | ----------------- | ------------------ |
| GET   | /api/patients     | Список пацієнтів   |
| POST  | /api/patients     | Додавання пацієнта |
| GET   | /api/doctors      | Список лікарів     |
| POST  | /api/doctors      | Додавання лікаря   |
| GET   | /api/appointments | Список прийомів    |
| POST  | /api/appointments | Створення прийому  |
| GET   | /health           | Перевірка сервера  |
| GET   | /version          | SHA коміту         |

Приклад створення пацієнта:

```powershell
$body = '{"name":"Test Marian","phone":"0950733514"}'
$headers = @{"Idempotency-Key" = "patient-001"}

Invoke-RestMethod http://127.0.0.1:3000/api/patients -Method Post -ContentType 'application/json' -Headers $headers -Body $body
```

Повторний запит з однаковим ключем та даними повертає наявний запис.

## HTTP-статуси

| Статус | Значення                               |
| ------ | -------------------------------------- |
| 200    | Список або результат повторного запиту |
| 201    | Запис створено                         |
| 400    | Неправильні дані                       |
| 404    | Маршрут не знайдено                    |
| 409    | Ключ вже використаний з іншими даними  |
| 500    | Внутрішня помилка                      |
| 503    | База тимчасово недоступна              |

## Логування

Кожен HTTP-запит отримує businessProcessId.
ID передається через AsyncLocalStorage та повертається у заголовку
X-Business-Process-Id.

Логи містять назву операції, результат та тривалість.
Особисті дані пацієнтів у логах не зберігаються.

## Перевірки

```powershell
npm.cmd run check
```

Перевіряються форматування, ESLint, синтаксис, smoke-test та автоматичні тести.
Перед commit та push перевірки запускаються через Husky.

## Тестування

Запуск всіх тестів:

    make test

Окремий запуск:

- make unit — unit-тести.
- make integration — інтеграційні тести.
- make e2e — E2E-тест.
- make coverage — перевірка покриття.
- make mutation — мутаційне тестування.

На Windows без Make:

    npm.cmd test
    npm.cmd run test:unit
    npm.cmd run test:integration
    npm.cmd run test:e2e
    npm.cmd run test:coverage
    npm.cmd run mutation

Для тестів використовуються окремі бази SQLite.
E2E перевіряє збереження даних після перезапуску сервера.

Всього 29 тестів. Покриття idempotency.js становить 100%.
Після доповнення unit-тестів Stryker виявляє 23 із 23 мутантів.

Звіт: standards/mutation-report.md.

## CI/CD

Для перевірки коду використовується GitHub Actions.
Перед merge перевіряються форматування, лінтер,
build, тести, назви комітів та запуск Docker.

Гілка main захищена від прямого push та merge
з невдалими перевірками.

## Staging

https://universum-clinic.onrender.com/health

Для розгортання використовується Render та Docker.
Після успішного CI у main запускається деплой.

Доступні маршрути для перевірки:

- /health стан сервера.
- /version SHA розгорнутого коміту.
- /api/patients список пацієнтів.

Міграції SQLite виконуються при запуску контейнера.

На безкоштовному Render дані можуть втрачатися
між деплоями. Staging використовується тільки
для тестових даних.
