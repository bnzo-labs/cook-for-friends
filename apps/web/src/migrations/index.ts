import * as migration_20261228_120000_charge_taxes from './20261228_120000_charge_taxes';
import * as migration_20261017_124119 from './20261017_124119';
import * as migration_20261017_174125_0001_init from './20261017_174125_0001_init';
import * as migration_20261017_183746_0002_auth_rate_limits from './20261017_183746_0002_auth_rate_limits';
import * as migration_20261018_114002_sessions_version from './20261018_114002_sessions_version';
import * as migration_20261020_004708_w2_multi_seat_course_status from './20261020_004708_w2_multi_seat_course_status';
import * as migration_20261031_220248_w2_jobs_send_email from './20261031_220248_w2_jobs_send_email';
import * as migration_20261108_171630_w2_jobs_stripe_sync from './20261108_171630_w2_jobs_stripe_sync';
import * as migration_20261109_070649_w3_schema from './20261109_070649_w3_schema';
import * as migration_20261114_130258_w4_security from './20261114_130258_w4_security';
import * as migration_20261116_022748_w4_07_session_cancel_job from './20261116_022748_w4_07_session_cancel_job';
import * as migration_20261223_123743_quotes_cake_requests from './20261223_123743_quotes_cake_requests';
import * as migration_20261223_145326_desserts_catalogue_schedule from './20261223_145326_desserts_catalogue_schedule';
import * as migration_20261224_134409_dessert_orders from './20261224_134409_dessert_orders';

export const migrations = [
  {
    up: migration_20261017_124119.up,
    down: migration_20261017_124119.down,
    name: '20261017_124119',
  },
  {
    up: migration_20261017_174125_0001_init.up,
    down: migration_20261017_174125_0001_init.down,
    name: '20261017_174125_0001_init',
  },
  {
    up: migration_20261017_183746_0002_auth_rate_limits.up,
    down: migration_20261017_183746_0002_auth_rate_limits.down,
    name: '20261017_183746_0002_auth_rate_limits',
  },
  {
    up: migration_20261018_114002_sessions_version.up,
    down: migration_20261018_114002_sessions_version.down,
    name: '20261018_114002_sessions_version',
  },
  {
    up: migration_20261020_004708_w2_multi_seat_course_status.up,
    down: migration_20261020_004708_w2_multi_seat_course_status.down,
    name: '20261020_004708_w2_multi_seat_course_status',
  },
  {
    up: migration_20261031_220248_w2_jobs_send_email.up,
    down: migration_20261031_220248_w2_jobs_send_email.down,
    name: '20261031_220248_w2_jobs_send_email',
  },
  {
    up: migration_20261108_171630_w2_jobs_stripe_sync.up,
    down: migration_20261108_171630_w2_jobs_stripe_sync.down,
    name: '20261108_171630_w2_jobs_stripe_sync',
  },
  {
    up: migration_20261109_070649_w3_schema.up,
    down: migration_20261109_070649_w3_schema.down,
    name: '20261109_070649_w3_schema',
  },
  {
    up: migration_20261114_130258_w4_security.up,
    down: migration_20261114_130258_w4_security.down,
    name: '20261114_130258_w4_security',
  },
  {
    up: migration_20261116_022748_w4_07_session_cancel_job.up,
    down: migration_20261116_022748_w4_07_session_cancel_job.down,
    name: '20261116_022748_w4_07_session_cancel_job',
  },
  {
    up: migration_20261223_123743_quotes_cake_requests.up,
    down: migration_20261223_123743_quotes_cake_requests.down,
    name: '20261223_123743_quotes_cake_requests',
  },
  {
    up: migration_20261223_145326_desserts_catalogue_schedule.up,
    down: migration_20261223_145326_desserts_catalogue_schedule.down,
    name: '20261223_145326_desserts_catalogue_schedule',
  },
  {
    up: migration_20261224_134409_dessert_orders.up,
    down: migration_20261224_134409_dessert_orders.down,
    name: '20261224_134409_dessert_orders'
  },
  {
    up: migration_20261228_120000_charge_taxes.up,
    down: migration_20261228_120000_charge_taxes.down,
    name: '20261228_120000_charge_taxes',
  },
];
