// A theorem with its figure and its proof as a LaTeX document.

import { tikz } from './export.js';
import { given } from './words.js';

const LETTERS = '(?:<i>[^<]*</i>(?:<sub>(?:<i>)?[^<]*(?:</i>)?</sub>)?(?:<sup>[^<]*</sup>)?)+';
const ATOM = `(?:∠\\(${LETTERS}, ${LETTERS}\\)|∠?${LETTERS}|√?\\d+°?|dir ${LETTERS}|[=+−·⟂∥∼≅](?= )|(?<= ):(?= ))`;
const FORMULA = new RegExp(`${ATOM}(?: ?${ATOM})*`, 'g');
const signs = {
  '∠': '\\angle ',
  '⟂': '\\perp',
  '∥': '\\parallel',
  '∼': '\\sim',
  '≅': '\\cong',
  '·': '\\cdot',
  '−': '-',
  '°': '^\\circ',
  'dir ': '\\operatorname{dir} ',
};

/** A sentence of words.js in LaTeX: what is set in letters and signs there becomes a formula. */
export function tex(html) {
  const formula = text => {
    const plain = text
      .replace(/<sub>(?:<i>)?([^<]*)(?:<\/i>)?<\/sub>/g, '_{$1}')
      .replace(/<sup>([^<]*)<\/sup>/g, '^{$1}')
      .replace(/√(\d+)/g, '\\sqrt{$1}')
      .replace(/<\/?i>/g, '')
      .replace(/dir |[∠⟂∥∼≅·−°]/g, sign => signs[sign]);
    return `$${plain}$`;
  };
  return html.replace(FORMULA, formula).replace(/<[^>]*>/g, '').replaceAll('’', "'").replaceAll('∎', '');
}

const lower = text => text.replace(/^(?:A|An|The|Triangles|Two) /, first => first.toLowerCase());

export function latex(figure, theorem, title = 'Theorem') {
  const { lines, steps } = theorem.proof;
  const item = ({ n, html, name, from }) => {
    const why = [name, from.map(l => l.n).join(', ')].filter(Boolean).join(': ');
    return `  \\item[${n}.] ${tex(html)}${why ? ` \\hfill \\textit{${tex(why)}}` : ''}`;
  };
  const added = lines.filter(({ kind }) => kind === 'added');
  return `\\documentclass[11pt]{article}
\\usepackage[T1]{fontenc}
\\usepackage{lmodern,amsmath,amssymb,amsthm,tikz}
\\newtheorem*{theorem}{${title}}
\\begin{document}

\\begin{center}
${tikz(figure)}\\end{center}

\\begin{theorem}
Given ${given(figure.clauses, figure.curves).map(({ html }) => tex(html)).join('; ')}. Then ${tex(lower(theorem.html))}.
\\end{theorem}

\\begin{proof}
${added.length ? `Add ${added.map(({ html }) => tex(lower(html))).join('; ')}. ` : ''}${steps} step${steps === 1 ? '' : 's'}; the numbers say which lines a step follows from.
\\begin{enumerate}
  \\setlength{\\itemsep}{2pt}\\setlength{\\parskip}{0pt}
${lines.map(item).join('\n')}
\\end{enumerate}
\\end{proof}

\\end{document}
`;
}
