# Hogwarts Mongo REST

REST API for a Hogwarts library, built with Express 5 and MongoDB.

## Commands

```bash
npm start
npm test
npm run seed
```

## Delete a book

`DELETE /api/books/:id` permanently deletes a book only when its status is `available`.

Successful deletion returns `200 OK`:

```json
{
  "message": "Book deleted.",
  "id": "507f1f77bcf86cd799439011"
}
```

| Situation | Status |
| --- | --- |
| Book deleted | 200 OK |
| Invalid ObjectId | 400 Bad Request |
| Book not found | 404 Not Found |
| Book currently borrowed | 409 Conflict |
| Unexpected error | 500 Internal Server Error |

Borrowed books cannot be deleted. This preserves active loan information until the book is returned.
