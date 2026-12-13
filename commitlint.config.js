export default {
  extends: ['@commitlint/config-conventional'],
  // dependabot capitalises its titles ("fix(deps): Bump x from 1 to 2")
  ignores: [
    (message) => {
      return /^\w+(\(.+\))?: Bump /.test(message)
    },
  ],
}
