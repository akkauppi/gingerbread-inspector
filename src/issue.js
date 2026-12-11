export class Issue extends Error {
  constructor(code, args = {}) {
    super(code);
    this.code = code;
    this.args = args;
  }
}
export const fail = (code, args) => {
  throw new Issue(code, args);
};
