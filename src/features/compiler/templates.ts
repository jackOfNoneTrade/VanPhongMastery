import type { LatexEngineKind, VirtualProjectFile } from './types';

export interface CompilerTemplate {
  id: string;
  name: string;
  description: string;
  engine: LatexEngineKind;
  files: VirtualProjectFile[];
}

const DEFAULT_REFS_BIB = `@book{knuth1984texbook,
  author    = {Donald E. Knuth},
  title     = {The {\\TeX}book},
  publisher = {Addison-Wesley},
  year      = {1984}
}

@article{lamport1994latex,
  author    = {Leslie Lamport},
  title     = {LaTeX: A Document Preparation System},
  journal   = {Addison-Wesley Professional},
  year      = {1994}
}
`;

export const COMPILER_TEMPLATES: CompilerTemplate[] = [
  {
    id: 'article-vi',
    name: 'Article tiếng Việt (T5 / XeLaTeX)',
    description: 'Mẫu bài báo khoa học tiếng Việt đầy đủ toán học, bảng booktabs và trích dẫn BibTeX.',
    engine: 'xelatex',
    files: [
      {
        name: 'main.tex',
        kind: 'tex',
        content: `\\documentclass[12pt,a4paper]{article}
\\usepackage[utf8]{inputenc}
\\usepackage[T5]{fontenc}
\\usepackage[vietnamese]{babel}
\\usepackage{amsmath, amssymb, amsthm}
\\usepackage{booktabs}
\\usepackage{graphicx}
\\usepackage[a4paper, margin=2.5cm]{geometry}

\\title{Nghiên cứu tối ưu tốc độ soạn thảo LaTeX học thuật}
\\author{Nguyễn Minh Anh \\\\ Khoa Công nghệ Thông tin}
\\date{\\today}

\\begin{document}
\\maketitle

\\begin{abstract}
Báo cáo trình bày quy trình luyện tập cú pháp LaTeX học thuật từ công thức cơ bản đến trích dẫn BibTeX, giúp rút ngắn thời gian hoàn thiện bài báo khoa học.
\\end{abstract}

\\section{Giới thiệu}\\label{sec:intro}
Hệ thống sắp chữ {\\TeX} do Knuth giới thiệu~\\cite{knuth1984texbook} và mở rộng bởi Lamport~\\cite{lamport1994latex} là tiêu chuẩn viết tài liệu khoa học.

\\section{Cơ sở toán học}\\label{sec:math}
Xét công thức nghiệm bậc hai và tổng Riemann chuẩn:
\\begin{equation}\\label{eq:quad}
  x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}
\\end{equation}

Theo phương trình~\\eqref{eq:quad} trong Mục~\\ref{sec:math}, biểu thức hội tụ ổn định:
\\[
  \\int_{0}^{\\infty} e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2}
\\]

\\begin{theorem}[Bất đẳng thức Cauchy-Schwarz]\\label{thm:cs}
  Với mọi $a_i, b_i \\in \\mathbb{R}$, ta có $\\left(\\sum_{i=1}^{n} a_i b_i\\right)^2 \\le \\left(\\sum_{i=1}^{n} a_i^2\\right)\\left(\\sum_{i=1}^{n} b_i^2\\right)$.
\\end{theorem}

\\section{Kết quả thử nghiệm}
\\begin{table}[htbp]
  \\centering
  \\caption{So sánh tốc độ gõ công thức trước và sau luyện tập}
  \\label{tab:speed}
  \\begin{tabular}{lcc}
    \\toprule
    Giai đoạn & WPM trung bình & Độ chính xác (\\%) \\\\
    \\midrule
    Tuần 1 & 18.5 & 89.2 \\\\
    Tuần 4 & 36.4 & 97.6 \\\\
    \\bottomrule
  \\end{tabular}
\\end{table}

\\bibliographystyle{plain}
\\bibliography{refs}
\\end{document}
`,
      },
      {
        name: 'refs.bib',
        kind: 'bib',
        content: DEFAULT_REFS_BIB,
      },
    ],
  },
  {
    id: 'article-standard',
    name: 'Article chuẩn (pdfLaTeX)',
    description: 'Mẫu bài báo chuẩn quốc tế ngắn gọn với amsmath, định lý và tài liệu tham khảo.',
    engine: 'pdflatex',
    files: [
      {
        name: 'main.tex',
        kind: 'tex',
        content: `\\documentclass[11pt,a4paper]{article}
\\usepackage{amsmath, amssymb, amsthm}
\\usepackage[a4paper, margin=2.5cm]{geometry}

\\title{A Concise Note on Linear Algebra and Convergence}
\\author{VanPhongMastery Author}
\\date{\\today}

\\begin{document}
\\maketitle

\\begin{abstract}
This short note illustrates standard LaTeX document structure, numbered equations, matrix notation, and cross-references.
\\end{abstract}

\\section{Problem Formulation}\\label{sec:formulation}
Consider a symmetric matrix $A \\in \\mathbb{R}^{2 \\times 2}$ with eigenvalues $\\lambda_1, \\lambda_2$:
\\begin{equation}\\label{eq:det}
  \\det\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix} = ad - bc
\\end{equation}

Equation~\\eqref{eq:det} in Section~\\ref{sec:formulation} follows classical typesetting conventions~\\cite{knuth1984texbook}.

\\section{Key Properties}
\\begin{itemize}
  \\item Eigenvalues of symmetric matrices are always real.
  \\item Orthogonal eigenvectors span $\\mathbb{R}^n$.
\\end{itemize}

\\bibliographystyle{plain}
\\bibliography{refs}
\\end{document}
`,
      },
      {
        name: 'refs.bib',
        kind: 'bib',
        content: DEFAULT_REFS_BIB,
      },
    ],
  },
];
