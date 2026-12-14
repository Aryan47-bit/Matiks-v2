from alembic import op

from api.schema1 import meta

revision = "lab1"
down_revision = None


def upgrade():
    meta.create_all(op.get_bind())


def downgrade():
    meta.drop_all(op.get_bind())
