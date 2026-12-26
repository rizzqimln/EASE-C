const tips = [
  {
    pattern: /expected ['`]?;['`]?/i,
    tip: 'A statement is missing a semicolon. Check the end of the line named in the message and the line just before it.',
  },
  {
    pattern: /undeclared|not declared in this scope|unknown type name/i,
    tip: 'The compiler met a name it does not know. Check the spelling, capitalization, and that the variable is declared before you use it.',
  },
  {
    pattern: /format .* expects|too many arguments for format|too few arguments for format/i,
    tip: 'The format specifier and the value do not match. Check that each %d has an int and each %c has a char.',
  },
  {
    pattern: /implicit declaration of function/i,
    tip: 'The function name is not known yet. Check its spelling and make sure the right header or function definition appears before the call.',
  },
  {
    pattern: /expected declaration or statement at end of input|expected ['`]?}['`]?/i,
    tip: 'A closing brace is missing. Match each { with a } before running again.',
  },
];

export function tipFor(compilerMessage) {
  if (!compilerMessage || typeof compilerMessage !== 'string') return null;
  const match = tips.find((entry) => entry.pattern.test(compilerMessage));
  return match ? match.tip : null;
}
