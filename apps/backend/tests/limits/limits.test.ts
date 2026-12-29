import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { PgDrizzle } from "../../src/db/PgDrizzle.ts";
import { limitSlotsTable } from "../../src/db/schema/limit-slots.table.ts";
import { listsTable } from "../../src/db/schema/lists.table.ts";
import { recoveryEmailDaysTable } from "../../src/db/schema/recovery-email-days.table.ts";
import { type LimitName, limits } from "../../src/limits/limits.ts";
import { purgeLimitSlots } from "../../src/limits/purgeLimitSlots.ts";
import { newList } from "../fixtures/list.fixture.ts";
import { makeTestCtx, SOCKET_ADDRESS_HEADER } from "../setup/make-test-ctx.ts";

const HOME = "203.0.113.7";
const CAMPUS = "198.51.100.20";
const TRUSTED_PROXY = "10.0.0.1";

describe("limits on recovery emails and new lists", () => {
	let ctx: Awaited<ReturnType<typeof makeTestCtx>>;

	beforeAll(async () => {
		ctx = await makeTestCtx();
	});

	afterAll(async () => {
		await ctx?.cleanup();
	});

	beforeEach(async () => {
		await ctx.runDb(
			Effect.gen(function* () {
				const db = yield* PgDrizzle;
				yield* db.delete(listsTable);
				yield* db.delete(limitSlotsTable);
				yield* db.delete(recoveryEmailDaysTable);
			}),
		);
		ctx.mailerCalls.length = 0;
		ctx.alertCalls.length = 0;
		ctx.mailerFailures.ownerLink = false;
		ctx.mailerFailures.alert = false;
		ctx.mailerHooks.duringOwnerLink = undefined;
	});

	/** POST a body from an address; answers the status and the error's tag, if any. */
	async function post(
		path: string,
		body: object,
		from: string,
		forwardedFor?: string,
	) {
		const response = await ctx.handler(
			new Request(`http://localhost${path}`, {
				method: "POST",
				headers: {
					"content-type": "application/json",
					[SOCKET_ADDRESS_HEADER]: from,
					...(forwardedFor === undefined
						? {}
						: {
								"x-forwarded-for": forwardedFor,
							}),
				},
				body: JSON.stringify(body),
			}),
		);
		const text = await response.text();
		const json = (text ? JSON.parse(text) : {}) as {
			_tag?: string;
			id?: string;
		};
		return {
			status: response.status,
			tag: json._tag,
			id: json.id,
		};
	}

	const recover = (email: string, from = HOME, forwardedFor?: string) =>
		post(
			"/recover/request",
			{
				email,
			},
			from,
			forwardedFor,
		);

	const claim = (
		from: string,
		list: {
			email: string;
			username: string;
		},
	) => post("/lists", list, from);

	/** Store a list directly, so that it counts toward no limit. */
	async function seedList() {
		const list = newList();
		await ctx.runDb(
			Effect.gen(function* () {
				const db = yield* PgDrizzle;
				yield* db.insert(listsTable).values(list);
			}),
		);
		return list;
	}

	/** Fill a limit without making the requests, leaving `free` slots. */
	function fill(limitName: LimitName, subject: string, free = 0) {
		return ctx.runDb(
			Effect.gen(function* () {
				const db = yield* PgDrizzle;
				yield* db.insert(limitSlotsTable).values(
					Array.from(
						{
							length: limits[limitName] - free,
						},
						() => ({
							limitName,
							subject,
							takenAt: new Date(),
						}),
					),
				);
			}),
		);
	}

	const slots = () =>
		ctx.runDb(
			Effect.gen(function* () {
				const db = yield* PgDrizzle;
				return yield* db.select().from(limitSlotsTable);
			}),
		);

	/** Make every slot look one hour older. */
	const waitAnHour = () =>
		ctx.runDb(
			Effect.gen(function* () {
				const db = yield* PgDrizzle;
				yield* db.update(limitSlotsTable).set({
					takenAt: sql`${limitSlotsTable.takenAt} - interval '1 hour'`,
				});
			}),
		);

	// The spellings and networks differ on purpose: neither gives a fourth email.
	test("sends an address 3 emails an hour, however it is typed and from any network", async () => {
		const { email } = await seedList();
		expect((await recover(email, "192.0.2.1")).status).toBe(200);
		expect((await recover(email.toUpperCase(), "192.0.2.2")).status).toBe(200);
		expect((await recover(`  ${email} `, "192.0.2.3")).status).toBe(200);

		const refused = await recover(
			email.replace("example", "ｅxample"),
			"192.0.2.4",
		);

		expect(refused.status).toBe(429);
		expect(refused.tag).toBe("RecoveryLinksAlreadySent");
		expect(ctx.mailerCalls).toHaveLength(3);

		// An hour later it works again on its own
		await waitAnHour();
		expect((await recover(email)).status).toBe(200);
	});

	test("keeps links already received working once the limit is reached", async () => {
		const { email } = await seedList();
		await Promise.all([
			recover(email),
			recover(email),
			recover(email),
		]);
		expect((await recover(email)).status).toBe(429);

		const token = ctx.mailerCalls[0]?.url.split("/").at(-1);
		const consumed = await post(
			"/recover/consume",
			{
				token,
			},
			HOME,
		);

		expect(consumed.status).toBe(200);
	});

	test("sends 20 recovery emails an hour for one network, whatever the address", async () => {
		await fill("recovery_emails_per_network", CAMPUS, 1);
		const first = await seedList();
		const second = await seedList();
		expect((await recover(first.email, CAMPUS)).status).toBe(200);

		const refused = await recover(second.email, CAMPUS);

		expect(refused.status).toBe(429);
		expect(refused.tag).toBe("NetworkLimitReached");
		expect(ctx.mailerCalls).toHaveLength(1);
		// Another network is not affected, nor is the address
		expect((await recover(second.email, HOME)).status).toBe(200);
	});

	test("creates 100 lists an hour for one network, and leaves reading alone", async () => {
		await fill("lists_created_per_network", CAMPUS, 1);
		const created = await claim(CAMPUS, newList());
		expect(created.status).toBe(200);

		const refusedList = newList();
		const refused = await claim(CAMPUS, refusedList);

		expect(refused.status).toBe(429);
		expect(refused.tag).toBe("NetworkLimitReached");
		// No list was created: the same one can be claimed from elsewhere
		expect((await claim(HOME, refusedList)).status).toBe(200);
		// The network at its limit still reads lists
		const read = await ctx.handler(
			new Request(`http://localhost/lists/${created.id}`, {
				headers: {
					[SOCKET_ADDRESS_HEADER]: CAMPUS,
				},
			}),
		);
		expect(read.status).toBe(200);
	});

	test("does not count requests refused for another reason", async () => {
		const taken = await seedList();

		expect((await recover("foo@")).status).toBe(422);
		expect((await recover("nobody@example.com")).status).toBe(422);
		expect(
			(
				await claim(HOME, {
					...newList(),
					email: taken.email,
				})
			).status,
		).toBe(422);
		expect(
			(
				await claim(HOME, {
					...newList(),
					username: taken.username,
				})
			).status,
		).toBe(422);

		expect(await slots()).toHaveLength(0);
	});

	test("does not count an email that could not be sent", async () => {
		const { email } = await seedList();
		ctx.mailerFailures.ownerLink = true;

		expect((await recover(email)).status).toBe(500);

		expect(await slots()).toHaveLength(0);
	});

	// The email still goes out, so hanging up must not win the slots back.
	test("counts an email whose requester hangs up during the send", async () => {
		const { email } = await seedList();
		const hangUp = new AbortController();
		ctx.mailerHooks.duringOwnerLink = async () => {
			hangUp.abort();
			await Bun.sleep(100);
		};

		await ctx
			.handler(
				new Request("http://localhost/recover/request", {
					method: "POST",
					headers: {
						"content-type": "application/json",
						[SOCKET_ADDRESS_HEADER]: HOME,
					},
					body: JSON.stringify({
						email,
					}),
					signal: hangUp.signal,
				}),
			)
			.catch(() => undefined);
		await Bun.sleep(300);

		expect(ctx.mailerCalls).toHaveLength(1);
		expect(await slots()).toHaveLength(2);
	});

	test("lets no parallel request past a limit", async () => {
		const { email } = await seedList();
		await fill("lists_created_per_network", HOME, 2);

		const recoveries = await Promise.all(
			Array.from(
				{
					length: 10,
				},
				() => recover(email),
			),
		);
		const claims = await Promise.all(
			Array.from(
				{
					length: 10,
				},
				() => claim(HOME, newList()),
			),
		);

		expect(recoveries.filter(({ status }) => status === 200)).toHaveLength(3);
		expect(ctx.mailerCalls).toHaveLength(3);
		expect(claims.filter(({ status }) => status === 200)).toHaveLength(2);
	});

	describe("client address", () => {
		test("ignores a forwarded address that no trusted proxy vouches for", async () => {
			const { email } = await seedList();

			await recover(email, HOME, "192.0.2.99");

			const subjects = (await slots()).map(({ subject }) => subject);
			expect(subjects).toContain(HOME);
			expect(subjects).not.toContain("192.0.2.99");
		});

		// The client wrote the left address; the proxy appended the right one.
		test("uses the address the trusted proxy added, not the one the client wrote", async () => {
			const { email } = await seedList();

			await recover(email, TRUSTED_PROXY, `192.0.2.99, ${CAMPUS}`);

			const subjects = (await slots()).map(({ subject }) => subject);
			expect(subjects).toContain(CAMPUS);
			expect(subjects).not.toContain("192.0.2.99");
		});
	});

	test("purges slots, and the addresses in them, once they are an hour old", async () => {
		await fill("recovery_emails_per_network", HOME);
		await waitAnHour();
		await fill("recovery_emails_per_network", CAMPUS);

		await ctx.runDb(purgeLimitSlots);

		const kept = new Set((await slots()).map(({ subject }) => subject));
		expect([
			...kept,
		]).toEqual([
			CAMPUS,
		]);
	});

	describe("daily volume alert", () => {
		/** Record recovery emails already sent today. The test threshold is 5. */
		const alreadySentToday = (sent: number) =>
			ctx.runDb(
				Effect.gen(function* () {
					const db = yield* PgDrizzle;
					yield* db.insert(recoveryEmailDaysTable).values({
						day: new Date().toISOString().slice(0, 10),
						sent,
					});
				}),
			);

		test("alerts the operator once when the threshold is passed, and keeps sending", async () => {
			await alreadySentToday(4);
			const lists = await Promise.all([
				seedList(),
				seedList(),
				seedList(),
				seedList(),
			]);

			// The fifth email reaches the threshold without passing it
			await recover(lists[0]?.email ?? "");
			expect(ctx.alertCalls).toHaveLength(0);

			const rest = await Promise.all(
				lists.slice(1).map(({ email }) => recover(email)),
			);

			expect(rest.map(({ status }) => status)).toEqual([
				200,
				200,
				200,
			]);
			expect(ctx.alertCalls).toHaveLength(1);
		});

		test("does not fail the request when the alert cannot be sent, and retries it", async () => {
			await alreadySentToday(5);
			const { email } = await seedList();
			ctx.mailerFailures.alert = true;

			expect((await recover(email)).status).toBe(200);

			ctx.mailerFailures.alert = false;
			await recover(email);
			expect(ctx.alertCalls).toHaveLength(1);
		});
	});
});
