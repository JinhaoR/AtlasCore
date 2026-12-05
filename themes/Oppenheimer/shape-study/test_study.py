import unittest
import numpy as np

from fields import basis, coefficients, density, directions, proposal, search, spin_only, validate
from playground import Cloud, read_picks


class ShapeStudy(unittest.TestCase):
    def test_search_space_and_replay(self):
        rng = np.random.default_rng(42)
        sizes, modes = set(), set()
        for i in range(600):
            terms = proposal(rng,i)
            validate(terms)
            sizes.add(len(terms))
            modes.update((l,m) for l,m,*_ in terms)
        self.assertEqual(sizes,{2,3,4})
        self.assertEqual(len(modes),25)
        picks = search(1479,60)
        self.assertTrue(picks)
        self.assertEqual(picks,search(1479,60))
        self.assertTrue(all(not spin_only(terms) for terms in picks))

    def test_rigid_rotation_filter(self):
        self.assertTrue(spin_only([[2,-2,1,0,-1],[2,0,1,.1,1],[3,1,.8,.2,2]]))
        self.assertTrue(spin_only([[1,0,1,0,1],[2,0,1,0,1]]))
        self.assertFalse(spin_only([[1,0,1,0,1],[2,0,1,0,2]]))

    def test_density_changes_and_closes_without_time_wrap(self):
        table = basis(directions(1600))
        for form in read_picks()[:-1]:
            terms = form["terms"]
            validate(terms)
            times = [0,.333,.667,1]
            np.testing.assert_allclose((abs(coefficients(terms,times))**2).sum(axis=1),1)
            d = density(terms,table,times)
            np.testing.assert_allclose(d.mean(axis=1),1,atol=.003)
            np.testing.assert_allclose(d[0],d[-1],atol=1e-12)
            self.assertGreater(np.mean(abs(d[0]-d[1])),.25)

    def test_drawn_reference_and_candidates_render_and_wrap(self):
        cloud = Cloud()
        for form in read_picks():
            terms = form["terms"]
            start = np.array(cloud.frame(terms,0,96))
            np.testing.assert_array_equal(start,cloud.frame(terms,1,96))
            self.assertFalse(np.array_equal(start,cloud.frame(terms,1/3,96)))
            self.assertFalse(np.array_equal(start,cloud.frame(terms,0,96,(1,.6))))


if __name__ == "__main__":
    unittest.main()
