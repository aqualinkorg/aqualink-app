import { DateTime } from 'luxon';

declare module 'luxon' {
  interface DateTime {
    toISOString(): string;
  }
}
DateTime.prototype.toISOString = function () {
  return this.toJSDate().toISOString();
};

export { DateTime };
