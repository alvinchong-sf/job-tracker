// The module's public surface. Other modules import from here, never from
// ./jobs.service directly. (Exception: *.schema.ts files may import another
// module's table purely to declare a foreign key.)
export { createJobsService, type JobsService } from "./jobs.service.js";
export { jobsRouter } from "./jobs.routes.js";
