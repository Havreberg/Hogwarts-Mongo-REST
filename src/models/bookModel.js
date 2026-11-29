const mongoose = require('mongoose');

const bookSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Title is required.'],
    trim: true,
    minlength: [1, 'Title cannot be empty.'],
  },
  author: {
    type: String,
    required: [true, 'Author is required.'],
    trim: true,
    minlength: [1, 'Author cannot be empty.'],
  },
  status: {
    type: String,
    enum: ['available', 'borrowed'],
    default: 'available',
    required: true,
  },
  borrowedBy: {
    type: mongoose.Schema.Types.ObjectId,
    default: null,
  },
  borrowedAt: {
    type: Date,
    default: null,
  },
});

module.exports = mongoose.model('Book', bookSchema);
