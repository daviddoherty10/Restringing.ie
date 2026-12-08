import importlib.util
from pathlib import Path
import unittest


SPEC = importlib.util.spec_from_file_location("rollback", Path(__file__).with_name("check-rollback-images.py"))
rollback = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(rollback)


class RollbackImageTest(unittest.TestCase):
    def test_digest_requires_matching_platform_and_revision(self):
        revision = "a" * 40
        digest = "sha256:" + "d" * 64
        metadata = {
            "manifest": {"digest": digest},
            "image": {
                "os": "linux",
                "architecture": "amd64",
                "config": {"Labels": {"org.opencontainers.image.revision": revision}},
            },
        }
        self.assertEqual(rollback.verify_image(metadata, revision, "amd64"), digest)
        with self.assertRaisesRegex(ValueError, "expected linux/arm64"):
            rollback.verify_image(metadata, revision, "arm64")
        with self.assertRaisesRegex(ValueError, "image revision label does not match"):
            rollback.verify_image(metadata, "b" * 40, "amd64")
        metadata["manifest"]["digest"] = "missing"
        with self.assertRaisesRegex(ValueError, "invalid registry digest"):
            rollback.verify_image(metadata, revision, "amd64")
