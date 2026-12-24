export class NotFoundError extends Error {
  override name = 'NotFoundError';
  // The same answer whether the record is missing or belongs to someone else.
  constructor(message = 'Not found.') {
    super(message);
  }
}

/** The request is fine, but not for the state things are in. */
export class ConflictError extends Error {
  override name = 'ConflictError';
}

export class InvalidRequestError extends Error {
  override name = 'InvalidRequestError';
}
