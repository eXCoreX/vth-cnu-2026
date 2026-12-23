# Діаграма діяльності: POST /api/v1/matches/submit

Діаграма показує, що відбувається після того, як гравець відправляє результат матчу: які сервіси викликаються, де запит може зупинитися і як відкочується архівація, якщо база не зберегла матч.

![Діаграма діяльності відправки матчу](01-matches-submit.png)

## Код діаграми (PlantUML)

```plantuml
@startuml
title POST /api/v1/matches/submit

|c| Frontend SPA (Client)
|m| match-analytics-service
|r| roster-service
|k| rank-calculator-service
|d| analytics_db

|c|
start
:Відправити результат матчу
POST /api/v1/matches/submit;

|m|
if (JWT-токен дійсний?) then ([ні])
  :401 Unauthorized;
  |c|
  :Показати помилку;
  stop
else ([так])
endif

|m|
if (Користувач має доступ?) then ([ні])
  :403 Forbidden;
  |c|
  :Показати помилку;
  stop
else ([так])
endif

|m|
:Запросити ростер
GET /api/v1/rosters/{id};
|r|
:Повернути ростер і його статус;
|m|
if (Ростер ARCHIVED?) then ([ARCHIVED])
  :409 Conflict;
  |c|
  :Показати, що матч уже відправлено;
  stop
else ([інакше])
endif

|m|
if (Ростер знайдено і він у статусі LOCKED?) then ([DRAFT або не знайдено])
  :400 Bad Request;
  |c|
  :Показати помилку;
  stop
else ([LOCKED])
endif

|m|
:Запросити рейтинг
POST /internal/v1/calculate-rating;
|k|
:Обчислити deltaRR і tierStatus;

|m|
:Архівувати ростер
POST /api/v1/rosters/{id}/archive;
|r|
:LOCKED -> ARCHIVED;

|m|
:Зберегти матч;
|d|
:INSERT matches, match_players
в одній транзакції;
|m|
if (Матч збережено?) then ([помилка БД])
  :Відкотити архівацію
  POST /api/v1/rosters/{id}/unarchive;
  |r|
  :ARCHIVED -> DRAFT;
  |m|
  :500 Internal Server Error;
  |c|
  :Показати помилку;
  stop
else ([збережено])
endif

|m|
:200 OK
matchId, deltaRR, tierStatus;
|c|
:Показати зміну рейтингу;
:Оновити ростер
GET /api/v1/rosters/{id};
stop
@enduml
```

## Пояснення

- **Спочатку архівація, потім запис у базу.** Ростер і матч лежать у різних базах, тому спільної транзакції немає. Якщо матч не зберігся, сервіс викликає `unarchive`. Це компенсаційна дія.
- **Після відкату ростер стає DRAFT, а не LOCKED.** Перед повторною відправкою його треба знову зафіксувати.
- **409 може прийти і під час архівації**, якщо хтось встиг відправити матч для цього ростеру між перевіркою статусу і викликом `archive`.
- **Виклики до інших сервісів повторюються** до трьох разів (`@Retryable`), щоб пережити холодний старт у Cloud Run.

## Чим поточний код відрізняється від діаграми

- `match-analytics-service` перевіряє лише те, що заголовок `Authorization: Bearer ...` є. Якщо токен недійсний, його відхиляє `roster-service`, і клієнт отримує 400, а не 401.
- Перевірки прав (403) у цьому запиті поки немає: відправити матч може будь-який гравець із токеном.
