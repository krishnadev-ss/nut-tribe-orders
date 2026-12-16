import { Queue, type JobsOptions } from 'bullmq';
import IORedis from 'ioredis';
import { config } from '../config.js';

export const connection = new IORedis(config.REDIS_URL, { maxRetriesPerRequest: null });

export const FULFILMENT_QUEUE = 'fulfilment';

/** Shiprocket can be down when a payment lands. Retry, don't lose the order. */
export const defaultJobOpts: JobsOptions = {
  attempts: 8,
  backoff: { type: 'exponential', delay: 5_000 },
  removeOnComplete: { age: 86_400, count: 1_000 },
  removeOnFail: false,
};

export const fulfilmentQueue = new Queue(FULFILMENT_QUEUE, { connection, defaultJobOptions: defaultJobOpts });

export type FulfilmentJob =
  | { kind: 'create_sr_order'; orderId: string }
  | { kind: 'assign_awb'; orderId: string }
  | { kind: 'request_pickup'; orderId: string };

export async function enqueue(job: FulfilmentJob, opts: JobsOptions = {}) {
  // jobId makes the enqueue itself idempotent under webhook redelivery.
  return fulfilmentQueue.add(job.kind, job, { jobId: `${job.kind}:${job.orderId}`, ...opts });
}
