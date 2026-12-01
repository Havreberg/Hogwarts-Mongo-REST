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
    type: String,
    trim: true,
    default: null,
  },
  borrowedAt: {
    type: Date,
    default: null,
  },
});

bookSchema.index({ title: 1, author: 1 }, { unique: true });

function loanStateError(path, message) {
  return new mongoose.Error.ValidatorError({ path, message });
}

bookSchema.pre('validate', function validateLoanState() {
  if (this.status === 'borrowed') {
    if (typeof this.borrowedBy !== 'string' || this.borrowedBy.length === 0) {
      this.invalidate('borrowedBy', 'Borrowed books must have a borrower.');
    }

    if (!(this.borrowedAt instanceof Date) || Number.isNaN(this.borrowedAt.valueOf())) {
      this.invalidate('borrowedAt', 'Borrowed books must have a borrow date.');
    }
  }

  if (this.status === 'available') {
    if (this.borrowedBy !== null) {
      this.invalidate('borrowedBy', 'Available books cannot have a borrower.');
    }

    if (this.borrowedAt !== null) {
      this.invalidate('borrowedAt', 'Available books cannot have a borrow date.');
    }
  }

});

bookSchema.pre('findOneAndUpdate', function validateLoanStateUpdate() {
  const set = this.getUpdate().$set ?? {};
  const changesLoanState = ['status', 'borrowedBy', 'borrowedAt']
    .some((field) => Object.hasOwn(set, field));

  if (!changesLoanState) {
    return;
  }

  if (!Object.hasOwn(set, 'status')) {
    throw loanStateError('status', 'Loan fields must be updated together with status.');
  }

  if (set.status === 'borrowed') {
    if (typeof set.borrowedBy !== 'string' || set.borrowedBy.trim().length === 0) {
      throw loanStateError('borrowedBy', 'Borrowed books must have a borrower.');
    }

    if (!(set.borrowedAt instanceof Date) || Number.isNaN(set.borrowedAt.valueOf())) {
      throw loanStateError('borrowedAt', 'Borrowed books must have a borrow date.');
    }
  }

  if (set.status === 'available' && (set.borrowedBy !== null || set.borrowedAt !== null)) {
    throw loanStateError('status', 'Available books cannot retain loan information.');
  }
});

module.exports = mongoose.model('Book', bookSchema);
