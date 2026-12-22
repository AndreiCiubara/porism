"""Statements used by several tests."""

ALTITUDES = "a b c = triangle a b c; h = on_tline h b a c, on_tline h c a b ? perp a h b c"

EULER = (
    "a b c = triangle a b c; o = circle o a b c; h = orthocenter h a b c; "
    "x = midpoint x b c; y = midpoint y a c; g = on_line g a x, on_line g b y ? coll o g h"
)

SIMSON = (
    "a b c = triangle a b c; p = on_circum p a b c; x = foot x p b c; y = foot y p c a; "
    "z = foot z p a b ? coll x y z"
)

CEVA = (
    "a b c = triangle a b c; d = on_line d b c; e = on_line e c a; "
    "p = on_line p a d, on_line p b e; f = on_line f c p, on_line f a b; "
    "q = on_line q d e, on_line q a b ? eqratio a f b f a q b q"
)

IMO_2000_P1 = (
    "a b = segment a b; g1 = on_tline g1 a a b; g2 = on_tline g2 b b a; "
    "m = on_circle m g1 a, on_circle m g2 b; n = on_circle n g1 a, on_circle n g2 b; "
    "c = on_pline c m a b, on_circle c g1 a; d = on_pline d m a b, on_circle d g2 b; "
    "e = on_line e a c, on_line e b d; p = on_line p a n, on_line p c d; "
    "q = on_line q b n, on_line q c d ? cong e p e q"
)

IMO_2012_P5 = (
    "c a b = r_triangle c a b; d = foot d c a b; x = on_line x c d; "
    "k = on_line k a x, on_circle k b c; l = on_line l b x, on_circle l a c; "
    "m = on_line m a l, on_line m b k ? cong m k m l"
)

# the converse of Stewart's theorem places a point on a line
PLACE = "a b c = iso_triangle a b c; x = mirror x a b; y = foot y x b c ? eqratio a b a x b y b c"

FALSE = "a b c = triangle a b c; m = midpoint m b c ? perp a m b c"
