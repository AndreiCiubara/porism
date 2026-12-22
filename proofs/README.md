# Proofs

The 30 problems of IMO-AG-30, as proved by `porism bench data/imo_ag_30.txt`, one CPU core per
problem. The statements are in AlphaGeometry's language. [`imo_ag_30.jsonl`](imo_ag_30.jsonl) holds
the same proofs with their exact coefficients, and the checker reads them without the engine:

```bash
porism check proofs/imo_ag_30.jsonl --statements data/imo_ag_30.txt
```

"Points" are the auxiliary points that the search added. A deduction is one use of a theorem.

| Problem | Attempts | Points | Deductions | Most used theorems |
|---|---:|---:|---:|---|
| [2000 P1](imo-2000-p1.txt) | – | – | 16 | angle at the centre; similar triangles, AA |
| [2000 P6](imo-2000-p6.txt) | – | – | 18 | equal sides, equal base angles; similar triangles, SSS |
| [2002 P2a](imo-2002-p2a.txt) | – | – | 7 | equal sides, equal base angles; similar triangles, SSS |
| [2002 P2b](imo-2002-p2b.txt) | – | – | 4 | equal sides, equal base angles; similar triangles, SSS |
| [2003 P4](imo-2003-p4.txt) | – | – | 17 | equal sides, equal base angles; similar triangles, AA |
| [2004 P1](imo-2004-p1.txt) | – | – | 14 | angle at the centre; equal sides, equal base angles |
| [2004 P5](imo-2004-p5.txt) | – | – | 7 | equal sides, equal base angles; inscribed angles |
| [2005 P5](imo-2005-p5.txt) | – | – | 17 | equal sides, equal base angles; parallels through one point |
| [2007 P4](imo-2007-p4.txt) | – | – | 9 | similar triangles, AA; perpendicular bisector |
| [2008 P1a](imo-2008-p1a.txt) | – | – | 11 | Stewart's theorem; a rational ratio |
| [2008 P1b](imo-2008-p1b.txt) | 1 | 1 | 38 | Stewart's theorem; a rational ratio |
| [2008 P6](imo-2008-p6.txt) | 14 | 3 | 59 | parallels through one point; law of sines around a cycle |
| [2009 P2](imo-2009-p2.txt) | – | – | 8 | ratios on a line; similar triangles, SAS |
| [2010 P2](imo-2010-p2.txt) | 30 | 1 | 15 | equal sides, equal base angles; angle at the centre |
| [2010 P4](imo-2010-p4.txt) | – | – | 13 | equal sides, equal base angles; similar triangles, AA |
| [2011 P6](imo-2011-p6.txt) | 8 | 1 | 43 | equal sides, equal base angles; similar triangles, SSS |
| [2012 P1](imo-2012-p1.txt) | – | – | 12 | equal sides, equal base angles; inscribed angles |
| [2012 P5](imo-2012-p5.txt) | 1 | 1 | 14 | law of sines around a cycle; angle at the centre |
| [2013 P4](imo-2013-p4.txt) | – | – | 12 | similar triangles, AA; angle at the centre |
| [2014 P4](imo-2014-p4.txt) | – | – | 4 | angle at the centre; similar triangles, AA |
| [2015 P3](imo-2015-p3.txt) | – | – | 24 | equal sides, equal base angles; law of sines around a cycle |
| [2015 P4](imo-2015-p4.txt) | – | – | 15 | equal sides, equal base angles; similar triangles, SSS |
| [2016 P1](imo-2016-p1.txt) | – | – | 15 | equal sides, equal base angles; inscribed angles |
| [2017 P4](imo-2017-p4.txt) | – | – | 10 | equal sides, equal base angles; angle at the centre |
| [2018 P1](imo-2018-p1.txt) | – | – | 10 | equal sides, equal base angles; angle at the centre |
| [2019 P2](imo-2019-p2.txt) | 7 | 2 | 22 | law of sines around a cycle; similar triangles, SAS |
| [2019 P6](imo-2019-p6.txt) | – | – | 23 | equal sides, equal base angles; similar triangles, AA |
| [2020 P1](imo-2020-p1.txt) | 50 | 2 | 10 | inscribed angles; parallels through one point |
| [2021 P3](imo-2021-p3.txt) | 429 | 4 | 42 | equal sides, equal base angles; law of sines around a cycle |
| [2022 P4](imo-2022-p4.txt) | – | – | 7 | parallels through one point; similar triangles, SSS |
