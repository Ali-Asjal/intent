export class NotFoundError extends Error {
  override name = 'NotFoundError';
  // The same answer whether the record is missing or belongs to someone else.
  constructor(message = 'Not found.') {
    super(message);
  }
}

export class InvalidRequestError extends Error {
  override name = 'InvalidRequestError';
}
