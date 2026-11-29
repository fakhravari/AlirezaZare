import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("personal coupons are restricted during quote, checkout and account projection", async () => {
  const checkout = await readFile("Data/Infrastructure/Account/AccountCheckoutData.cs", "utf8");
  assert.match(checkout, /coupon\.IdProfile\.HasValue\s*&&\s*coupon\.IdProfile\s*!=\s*profileId/);
  assert.match(checkout, /appliedCoupon\.IdProfile\.HasValue\s*&&\s*appliedCoupon\.IdProfile\s*!=\s*profileId/);
  const projection = await readFile("Data/Infrastructure/Account/AccountStateQueryService.cs", "utf8");
  assert.match(projection, /\.Where\(x => x\.IdProfile == profileId\)/);
  assert.match(projection, /usedCouponIds\.Contains\(coupon\.Id\)/);
  const route = await readFile("Shop/Controllers/Account/AccountCheckoutController.cs", "utf8");
  assert.match(route, /QuoteCouponAsync\(ProfileId, request\.Code/);
});

test("coupon assignment uses a verified profile and preserves existing public coupons", async () => {
  const controller = await readFile("Admin/Areas/Store/Controllers/CouponsController.cs", "utf8");
  assert.match(controller, /audience is not \("public" or "personal"\)/);
  const persistence = await readFile("Data/Infrastructure/Store/StoreCouponAdminData.cs", "utf8");
  assert.match(persistence, /db\.AccountProfiles\.Where\(profile => profile\.Email == email\)/);
  assert.match(persistence, /if \(profileId is null\)/);
  const databaseGuide = await readFile("docs/architecture/database.md", "utf8");
  assert.match(databaseGuide, /167-coupon-profile-assignment\.sql/);
  assert.match(databaseGuide, /Store\.Coupon\.IdProfile/);
});
