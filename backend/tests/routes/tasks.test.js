import { describe, expect, it } from "vitest";
import request from "supertest";
import taskRoutes from "../../routes/taskRoutes.js";
import Task from "../../models/Task.js";
import { buildApp } from "../helpers/app.js";
import { authHeader, createUser } from "../helpers/factories.js";

const app = buildApp({ "/api/tasks": taskRoutes });

const tomorrow = () => new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
const yesterday = () => new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

const makeTask = (creator, overrides = {}) =>
  Task.create({ title: "Task", dueDate: tomorrow(), createdBy: creator._id, ...overrides });

describe("POST /api/tasks", () => {
  it("creates a task with defaults and populated assignees", async () => {
    const manager = await createUser({ roles: ["manager"] });
    const exec = await createUser({ roles: ["executive"], name: "Ravi" });

    const res = await request(app)
      .post("/api/tasks")
      .set(authHeader(manager))
      .send({ title: "File GST", dueDate: tomorrow(), assignedTo: [exec.id] });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ title: "File GST", status: "pending", priority: "medium", progress: 0 });
    expect(res.body.data.assignedTo[0]).toMatchObject({ _id: exec.id, name: "Ravi" });
    expect(res.body.data.createdBy._id).toBe(manager.id);
  });

  it.each([
    [{ dueDate: tomorrow() }, "title"],
    [{ title: "No date" }, "dueDate"],
  ])("returns 400 when %j is missing %s", async (body) => {
    const manager = await createUser({ roles: ["manager"] });
    const res = await request(app).post("/api/tasks").set(authHeader(manager)).send(body);
    expect(res.status).toBe(400);
  });

  it("returns 400 when assigning a non-executive", async () => {
    const manager = await createUser({ roles: ["manager"] });
    const otherManager = await createUser({ roles: ["manager"] });

    const res = await request(app)
      .post("/api/tasks")
      .set(authHeader(manager))
      .send({ title: "x", dueDate: tomorrow(), assignedTo: [otherManager.id] });

    expect(res.status).toBe(400);
    expect(await Task.countDocuments()).toBe(0);
  });

  it("rejects an invalid status enum", async () => {
    const manager = await createUser({ roles: ["manager"] });
    const res = await request(app).post("/api/tasks").set(authHeader(manager)).send({ title: "x", dueDate: tomorrow(), status: "done" });
    expect(res.status).toBe(500);
  });
});

describe("GET /api/tasks", () => {
  it("shows managers every task, with pagination metadata", async () => {
    const manager = await createUser({ roles: ["manager"] });
    await makeTask(manager, { title: "A" });
    await makeTask(manager, { title: "B" });
    await makeTask(manager, { title: "C" });

    const res = await request(app).get("/api/tasks?limit=2").set(authHeader(manager));

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.pagination).toEqual({ currentPage: 1, totalPages: 2, totalItems: 3, itemsPerPage: 2 });
  });

  it("shows executives only the tasks assigned to them", async () => {
    const manager = await createUser({ roles: ["manager"] });
    const exec = await createUser({ roles: ["executive"] });
    const otherExec = await createUser({ roles: ["executive"] });
    await makeTask(manager, { title: "Mine", assignedTo: [exec._id] });
    await makeTask(manager, { title: "Theirs", assignedTo: [otherExec._id] });

    const res = await request(app).get("/api/tasks").set(authHeader(exec));

    expect(res.body.data.map((t) => t.title)).toEqual(["Mine"]);
  });

  it("filters by status and search text", async () => {
    const manager = await createUser({ roles: ["manager"] });
    await makeTask(manager, { title: "Trademark filing", status: "completed" });
    await makeTask(manager, { title: "Trademark reply", status: "pending" });
    await makeTask(manager, { title: "Company audit", status: "pending" });

    const res = await request(app).get("/api/tasks?status=pending&search=trademark").set(authHeader(manager));

    expect(res.body.data.map((t) => t.title)).toEqual(["Trademark reply"]);
  });

  it("filters overdue tasks (past due and not completed)", async () => {
    const manager = await createUser({ roles: ["manager"] });
    await makeTask(manager, { title: "Late", dueDate: yesterday() });
    await makeTask(manager, { title: "Late but done", dueDate: yesterday(), status: "completed" });
    await makeTask(manager, { title: "On time" });

    const res = await request(app).get("/api/tasks?overdue=true").set(authHeader(manager));

    expect(res.body.data.map((t) => t.title)).toEqual(["Late"]);
  });

  // KNOWN SECURITY BUG: getTasks only narrows results for executives. Any other
  // role, including `client` (customer portal accounts), receives every task.
  it.fails("does not show a client other people's tasks", async () => {
    const manager = await createUser({ roles: ["manager"] });
    const client = await createUser({ roles: ["client"] });
    await makeTask(manager, { title: "Internal" });

    const res = await request(app).get("/api/tasks").set(authHeader(client));

    expect(res.body.data).toHaveLength(0);
  });
});

describe("GET /api/tasks/:id", () => {
  it("returns 404 for a missing task", async () => {
    const manager = await createUser({ roles: ["manager"] });
    const res = await request(app).get("/api/tasks/64b000000000000000000000").set(authHeader(manager));
    expect(res.status).toBe(404);
  });

  it("returns 403 to an executive who is not assigned", async () => {
    const manager = await createUser({ roles: ["manager"] });
    const exec = await createUser({ roles: ["executive"] });
    const task = await makeTask(manager);

    const res = await request(app).get(`/api/tasks/${task.id}`).set(authHeader(exec));

    expect(res.status).toBe(403);
  });

  it("returns the task to an assigned executive", async () => {
    const manager = await createUser({ roles: ["manager"] });
    const exec = await createUser({ roles: ["executive"] });
    const task = await makeTask(manager, { assignedTo: [exec._id] });

    const res = await request(app).get(`/api/tasks/${task.id}`).set(authHeader(exec));

    expect(res.status).toBe(200);
    expect(res.body.data._id).toBe(task.id);
  });
});

describe("PATCH /api/tasks/:id/status", () => {
  it("sets progress to 100 when completed", async () => {
    const manager = await createUser({ roles: ["manager"] });
    const exec = await createUser({ roles: ["executive"] });
    const task = await makeTask(manager, { assignedTo: [exec._id], progress: 40 });

    const res = await request(app).patch(`/api/tasks/${task.id}/status`).set(authHeader(exec)).send({ status: "completed" });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: "completed", progress: 100 });
  });

  it("returns 400 for an invalid status", async () => {
    const manager = await createUser({ roles: ["manager"] });
    const task = await makeTask(manager);
    const res = await request(app).patch(`/api/tasks/${task.id}/status`).set(authHeader(manager)).send({ status: "done" });
    expect(res.status).toBe(400);
  });

  it("returns 403 to an executive who is not assigned", async () => {
    const manager = await createUser({ roles: ["manager"] });
    const exec = await createUser({ roles: ["executive"] });
    const task = await makeTask(manager);
    const res = await request(app).patch(`/api/tasks/${task.id}/status`).set(authHeader(exec)).send({ status: "completed" });
    expect(res.status).toBe(403);
  });
});

describe("PUT /api/tasks/:id", () => {
  it("lets an assigned executive update the task", async () => {
    const manager = await createUser({ roles: ["manager"] });
    const exec = await createUser({ roles: ["executive"] });
    const task = await makeTask(manager, { assignedTo: [exec._id] });

    const res = await request(app).put(`/api/tasks/${task.id}`).set(authHeader(exec)).send({ progress: 60 });

    expect(res.status).toBe(200);
    expect(res.body.data.progress).toBe(60);
  });

  it("enforces the progress range through schema validators", async () => {
    const manager = await createUser({ roles: ["manager"] });
    const task = await makeTask(manager);
    const res = await request(app).put(`/api/tasks/${task.id}`).set(authHeader(manager)).send({ progress: 150 });
    expect(res.status).toBe(500);
    expect((await Task.findById(task._id)).progress).toBe(0);
  });
});

describe("DELETE /api/tasks/:id", () => {
  it("is forbidden for executives", async () => {
    const manager = await createUser({ roles: ["manager"] });
    const exec = await createUser({ roles: ["executive"] });
    const task = await makeTask(manager, { assignedTo: [exec._id] });

    const res = await request(app).delete(`/api/tasks/${task.id}`).set(authHeader(exec));

    expect(res.status).toBe(403);
    expect(await Task.findById(task._id)).not.toBeNull();
  });

  it("lets a manager delete", async () => {
    const manager = await createUser({ roles: ["manager"] });
    const task = await makeTask(manager);
    const res = await request(app).delete(`/api/tasks/${task.id}`).set(authHeader(manager));
    expect(res.status).toBe(200);
    expect(await Task.findById(task._id)).toBeNull();
  });
});

describe("GET /api/tasks/stats", () => {
  it("counts tasks by status, including overdue, for a manager", async () => {
    const manager = await createUser({ roles: ["manager"] });
    await makeTask(manager, { status: "pending", dueDate: yesterday() });
    await makeTask(manager, { status: "in-progress" });
    await makeTask(manager, { status: "completed", dueDate: yesterday() });

    const res = await request(app).get("/api/tasks/stats").set(authHeader(manager));

    expect(res.body.data).toMatchObject({ total: 3, pending: 1, inProgress: 1, completed: 1, blocked: 0, overdue: 1 });
  });

  it("returns zeros when there are no tasks", async () => {
    const manager = await createUser({ roles: ["manager"] });
    const res = await request(app).get("/api/tasks/stats").set(authHeader(manager));
    expect(res.body.data).toEqual({ total: 0, pending: 0, inProgress: 0, blocked: 0, completed: 0, overdue: 0 });
  });

  // KNOWN BUG: for executives the controller matches assignedTo against the
  // user id *string*. Aggregation $match does not cast to ObjectId, so an
  // executive's stats are always zero.
  it.fails("counts an executive's own tasks", async () => {
    const manager = await createUser({ roles: ["manager"] });
    const exec = await createUser({ roles: ["executive"] });
    await makeTask(manager, { assignedTo: [exec._id] });

    const res = await request(app).get("/api/tasks/stats").set(authHeader(exec));

    expect(res.body.data.total).toBe(1);
  });
});
