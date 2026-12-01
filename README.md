# Hogwarts Mongo REST

Et REST API til Hogwarts-biblioteket, bygget med Express 5, MongoDB, Mongoose og Joi. API'et kan oprette, hente, udlåne, aflevere og slette bøger under beskyttelse af validering og atomiske databaseoperationer.

## Krav og opsætning

- Node.js
- En MongoDB-instans konfigureret som replica set med navnet `rs0`

Installer afhængigheder og opret den lokale miljøfil:

```bash
npm install
copy .env.example .env
```

Start applikationen, seed startbøgerne eller kør testene:

```bash
npm start
npm run dev
npm run seed
npm test
```

Serveren opretter MongoDB-forbindelsen, før den lytter på HTTP-porten. Ved `SIGINT` eller `SIGTERM` stopper den med at modtage requests og lukker derefter databaseforbindelsen kontrolleret.

## Miljøvariabler og MongoDB

| Variabel | Formål | Eksempel |
| --- | --- | --- |
| `PORT` | HTTP-port | `3000` |
| `MONGODB_URI` | MongoDB-forbindelsesstreng | `mongodb://localhost:27017/hogwarts?replicaSet=rs0` |
| `MONGODB_SERVER_SELECTION_TIMEOUT_MS` | Maksimal ventetid på en databaseforbindelse | `5000` |

`MONGODB_URI` skal inkludere `replicaSet=rs0`. Health-endpointet returnerer `200`, når Mongoose er forbundet, og `503`, hvis den kørende server mister databaseforbindelsen.

## Arkitektur

```mermaid
flowchart LR
  Client[Klient] --> App[Express app og middleware]
  App --> Routes[Routes]
  Routes --> Validation[Joi validation middleware]
  Validation --> Controller[Controller]
  Controller --> Service[Service]
  Service --> Repository[Repository]
  Repository --> Mongo[(MongoDB)]
  App --> Errors[notFound og central error handler]
  Validation --> Errors
  Controller --> Errors
```

Ansvarsfordelingen er bevidst opdelt:

- **Controller** oversætter HTTP til servicekald og bruger kun validerede værdier fra `req.validated`.
- **Service** ejer forretningsregler og afgør, om en mislykket atomisk operation skal blive til `404` eller `409`.
- **Repository** indeholder Mongoose-kald og atomiske databaseoperationer.
- **Middleware** parser JSON, validerer requests, håndterer ukendte routes og formaterer fejl.

Express 5 håndterer automatisk afviste promises fra `async` route handlers. Controllers kan derfor kaste fejl eller lade promise-fejl boble op uden en custom `asyncHandler`-wrapper; den centrale error handler modtager fejlen.

## Validering og fejlhåndtering

Joi validerer request body og route-parametre før controlleren kører. Valideringen bruger `abortEarly: false`, afviser ukendte felter, normaliserer strings med `.trim()` og gemmer resultatet i `req.validated.body` eller `req.validated.params`.

Et ugyldigt request returnerer det fælles format:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed.",
    "details": [
      {
        "field": "title",
        "message": "\"title\" is required"
      }
    ]
  }
}
```

Ugyldig JSON bliver til `400 INVALID_JSON`. Kendte domænefejl returnerer `404` eller `409`; uventede fejl returnerer `500 INTERNAL_SERVER_ERROR` uden stack trace eller interne detaljer til klienten.

## Dataintegritet og atomiske operationer

Bogmodellen har statusserne `available` og `borrowed`.

- En `borrowed` bog skal have `borrowedBy` og `borrowedAt`.
- En `available` bog skal have begge lånefelter sat til `null`.
- Et compound unique index på `title` og `author` forhindrer dubletter, også ved parallel seeding.

Udlån bruger atomisk `findOneAndUpdate({ _id, status: 'available' })`. To elever kan derfor ikke begge låne samme bog: præcis én opdatering kan matche den ledige status. Aflevering bruger tilsvarende `status: 'borrowed'`, og sletning bruger atomisk `findOneAndDelete({ _id, status: 'available' })`.

En udlånt bog kan ikke slettes. Det bevarer aktive låneoplysninger, indtil bogen afleveres.

## Seed-data

Kør seed-scriptet med:

```bash
npm run seed
```

Scriptet forbinder til databasen, indsætter manglende startbøger og lukker forbindelsen igen. Det bruger `$setOnInsert`, så gentagne kørsel ikke overskriver aktive lån. Startbøgerne er:

- *Advanced Potion-Making* — Libatius Borage
- *Hogwarts: A History* — Bathilda Bagshot
- *The Standard Book of Spells* — Miranda Goshawk

## API

| Method | Endpoint | Succes | Mulige fejl |
| --- | --- | --- | --- |
| `GET` | `/health` | `200 OK` | `503 Service Unavailable` |
| `GET` | `/api/books` | `200 OK` | `500 Internal Server Error` |
| `POST` | `/api/books` | `201 Created` | `400 Bad Request`, `409 Conflict`, `500 Internal Server Error` |
| `POST` | `/api/books/:id/borrow` | `200 OK` | `400 Bad Request`, `404 Not Found`, `409 Conflict`, `500 Internal Server Error` |
| `POST` | `/api/books/:id/return` | `200 OK` | `400 Bad Request`, `404 Not Found`, `409 Conflict`, `500 Internal Server Error` |
| `DELETE` | `/api/books/:id` | `200 OK` | `400 Bad Request`, `404 Not Found`, `409 Conflict`, `500 Internal Server Error` |

### Opret bog

```http
POST /api/books
Content-Type: application/json

{
  "title": "Advanced Potion-Making",
  "author": "Libatius Borage"
}
```

Nye bøger oprettes med `status: "available"`, `borrowedBy: null` og `borrowedAt: null`. Klienten må ikke sende status- eller lånefelter.

### Udlån bog

```http
POST /api/books/:id/borrow
Content-Type: application/json

{
  "studentName": "Hermione Granger"
}
```

`id` skal være præcis 24 hexadecimale tegn. Elevnavnet trimmes og må ikke være tomt. En allerede udlånt bog returnerer `409 BOOK_ALREADY_BORROWED`.

### Aflever bog

```http
POST /api/books/:id/return
```

Aflevering nulstiller `borrowedBy` og `borrowedAt` atomisk. En allerede ledig bog returnerer `409 BOOK_ALREADY_AVAILABLE`.

### Slet bog

```http
DELETE /api/books/:id
```

Kun ledige bøger kan slettes. Et vellykket svar er:

```json
{
  "message": "Book deleted.",
  "id": "507f1f77bcf86cd799439011"
}
```

En udlånt bog returnerer `409 BOOK_CURRENTLY_BORROWED` og ændres ikke.

## Test

Kør hele testpakken med:

```bash
npm test
```

Testene anvender `node:test`, `node:assert/strict`, Supertest og `mongodb-memory-server`. De opretter en separat in-memory MongoDB og bruger derfor ikke den database, der er angivet i `.env`.

Testdækningen omfatter blandt andet Joi-validering, standardiserede fejl, modelinvarianter, seeding, endpoint-responser, parallelle seed-kørsler og atomiske borrow/return/delete-race-scenarier.

Senest verificerede resultat: **36/36 tests bestået**.

## Review improvements

Efter code review blev følgende forbedringer implementeret:

- Unique index og fejlhåndtering ved parallel seeding.
- Modelregler for konsistente lånefelter.
- Fælles service-hjælper til ensartet `404`/`409`-klassifikation.
- Støjfri forventet-500-test, mens produktionsfejl stadig logges.
- Gentagen concurrency-test for dobbeltudlån med ti friske bøger.

## Postman Test

GET health 

200

![img.png](images/img.png)

GET books

200

![img_1.png](images/img_1.png)

POST books

200

![img_2.png](images/img_2.png)

400

![img_3.png](images/img_3.png)

POST borrow book

200

![img_4.png](images/img_4.png)

400

![img_5.png](images/img_5.png)

409

![img_6.png](images/img_6.png)

POST return book

200

![img_7.png](images/img_7.png)

409

![img_8.png](images/img_8.png)

DELETE book

200

![img_9.png](images/img_9.png)

404

![img_10.png](images/img_10.png)

## Mongodb

![img_11.png](images/img_11.png)