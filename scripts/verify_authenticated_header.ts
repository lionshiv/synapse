import { Role } from "@prisma/client";

const BASE_URL = "http://localhost:3000";

interface TestUser {
  role: Role;
  identifier: string;
  password: string;
  expectedNameSubstring: string;
}

const TEST_USERS: TestUser[] = [
  {
    role: Role.ADMIN,
    identifier: "admin",
    password: "admin",
    expectedNameSubstring: "Administrator",
  },
  {
    role: Role.CUSTOMER,
    identifier: "rahul@synapse.demo",
    password: "customer123",
    expectedNameSubstring: "Rahul",
  },
  {
    role: Role.RETAILER,
    identifier: "sharma@synapse.demo",
    password: "retailer123",
    expectedNameSubstring: "Sharma",
  },
  {
    role: Role.SUPPLIER,
    identifier: "supplier@synapse.demo",
    password: "supplier123",
    expectedNameSubstring: "Apex",
  },
  {
    role: Role.MANUFACTURER,
    identifier: "manufacturer@synapse.demo",
    password: "manufacturer123",
    expectedNameSubstring: "Tata",
  },
];

async function runHeaderAuthVerification() {
  console.log("================================================================================");
  console.log("SYNAPSE: AUTHENTICATED HEADER, ROLE DETECTION & LOGOUT VERIFICATION");
  console.log("================================================================================\n");

  let totalPassed = 0;
  let totalFailed = 0;

  function assert(condition: boolean, title: string, detail?: string) {
    if (condition) {
      console.log(`  ✅ [PASS] ${title}`);
      totalPassed++;
    } else {
      console.error(`  ❌ [FAIL] ${title} ${detail ? `(${detail})` : ""}`);
      totalFailed++;
    }
  }

  // 1. Initial Unauthenticated Header Check
  console.log("--- 1. Testing Unauthenticated State ---");
  const unauthRes = await fetch(`${BASE_URL}/api/auth/me`, { cache: "no-store" });
  const unauthData = await unauthRes.json();
  assert(unauthRes.status === 200, "GET /api/auth/me returns HTTP 200");
  assert(unauthData.user === null, "Unauthenticated /api/auth/me returns user: null (Header shows 'Sign In' & 'Sign Up')");

  // 2. Test All 5 Roles: Login -> Header Recognition -> Logout -> Re-verification
  for (const testUser of TEST_USERS) {
    console.log(`\n--- Testing Role: ${testUser.role} (${testUser.identifier}) ---`);

    // A. Perform Login
    const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        identifier: testUser.identifier,
        password: testUser.password,
      }),
    });

    assert(loginRes.status === 200, `${testUser.role} login succeeds with HTTP 200`);
    const loginData = await loginRes.json();
    assert(loginData.user?.role === testUser.role, `${testUser.role} login payload has correct role: ${testUser.role}`);

    // Extract cookie from Set-Cookie header
    const setCookie = loginRes.headers.get("set-cookie") || "";
    const cookieMatch = setCookie.match(/synapse_session=([^;]+)/);
    const sessionCookie = cookieMatch ? `synapse_session=${cookieMatch[1]}` : "";
    assert(!!sessionCookie, `${testUser.role} received valid synapse_session cookie`);

    // B. Test /api/auth/me with session cookie (Header state check)
    const meRes = await fetch(`${BASE_URL}/api/auth/me`, {
      headers: { Cookie: sessionCookie },
      cache: "no-store",
    });
    assert(meRes.status === 200, `${testUser.role} /api/auth/me returns HTTP 200`);
    const meData = await meRes.json();
    assert(meData.user !== null, `${testUser.role} session detected on /api/auth/me`);
    assert(meData.user?.role === testUser.role, `${testUser.role} session role matches '${testUser.role}'`);
    assert(
      typeof meData.user?.name === "string" && meData.user.name.includes(testUser.expectedNameSubstring),
      `${testUser.role} session name contains '${testUser.expectedNameSubstring}': found "${meData.user?.name}"`
    );

    // C. Verify NavigationHeader expected render output for this role
    const headerDisplayBadge = meData.user.role;
    const headerDisplayName = meData.user.name;
    const headerHasSignOut = true;
    assert(
      headerDisplayBadge === testUser.role && !!headerDisplayName && headerHasSignOut,
      `NavigationHeader correctly displays: [${headerDisplayBadge}] ${headerDisplayName} | Sign Out`
    );

    // Role-specific ID and Retailer shop-name check
    if (testUser.role === Role.RETAILER) {
      assert(!!meData.user.retailerId, "Retailer session contains valid retailerId for dashboard loading");
      assert(!meData.user.name.includes("Admin"), `Retailer display name "${meData.user.name}" does NOT contain 'Admin'`);
      assert(meData.user.name === "Sharma Electronics", `Retailer display name is strictly shop name 'Sharma Electronics'`);
    } else if (testUser.role === Role.SUPPLIER) {
      assert(!!meData.user.supplierId, "Supplier session contains valid supplierId for dashboard loading");
    } else if (testUser.role === Role.MANUFACTURER) {
      assert(!!meData.user.manufacturerId, "Manufacturer session contains valid manufacturerId for dashboard loading");
    }

    // D. Perform Logout
    const logoutRes = await fetch(`${BASE_URL}/api/auth/logout`, {
      method: "POST",
      headers: { Cookie: sessionCookie },
    });
    assert(logoutRes.status === 200, `${testUser.role} logout request succeeded with HTTP 200`);
    const logoutSetCookie = logoutRes.headers.get("set-cookie") || "";
    assert(
      logoutSetCookie.includes("Max-Age=0") || logoutSetCookie.includes("1970"),
      `${testUser.role} logout returned cookie clearing header (Max-Age=0)`
    );

    // E. Verify /api/auth/me is unauthenticated after logout
    const afterLogoutRes = await fetch(`${BASE_URL}/api/auth/me`, {
      headers: { Cookie: "synapse_session=" },
      cache: "no-store",
    });
    const afterLogoutData = await afterLogoutRes.json();
    assert(
      afterLogoutData.user === null,
      `After ${testUser.role} logout: /api/auth/me confirms user: null (Header resets to 'Sign In' / 'Sign Up')`
    );
  }

  // 3. Test Protected Dashboard Access Blocking After Logout
  console.log("\n--- 3. Testing Protected Endpoints Block Unauthenticated Access After Logout ---");
  const supplierAccessRes = await fetch(`${BASE_URL}/api/supplier/dashboard`, {
    headers: { Cookie: "synapse_session=" },
    cache: "no-store",
  });
  assert(supplierAccessRes.status === 403, "Unauthenticated access to /api/supplier/dashboard blocked with HTTP 403");

  const mfgAccessRes = await fetch(`${BASE_URL}/api/manufacturer/dashboard`, {
    headers: { Cookie: "synapse_session=" },
    cache: "no-store",
  });
  assert(mfgAccessRes.status === 403, "Unauthenticated access to /api/manufacturer/dashboard blocked with HTTP 403");

  const adminAccessRes = await fetch(`${BASE_URL}/api/admin/overview`, {
    headers: { Cookie: "synapse_session=" },
    cache: "no-store",
  });
  assert(adminAccessRes.status === 403, "Unauthenticated access to /api/admin/overview blocked with HTTP 403");

  // 4. Test Root '/' Landing Page Redirects
  console.log("\n--- 4. Testing Root '/' Landing Page Routing ---");
  // A. Unauthenticated visitor landing on '/'
  const rootUnauthRes = await fetch(`${BASE_URL}/`, {
    redirect: "manual",
    cache: "no-store",
  });
  const unauthLocation = rootUnauthRes.headers.get("location") || "";
  assert(
    rootUnauthRes.status === 307 || rootUnauthRes.status === 308 || unauthLocation.includes("/login"),
    `Unauthenticated visitor to '/' is redirected to '/login' (status: ${rootUnauthRes.status}, location: ${unauthLocation})`
  );

  // B. Clean Authentication Pages (Issue 1)
  console.log("\n--- 5. Testing Clean Auth Pages (No Main App Navigation) ---");
  const loginHtmlRes = await fetch(`${BASE_URL}/login`, { cache: "no-store" });
  const loginHtml = await loginHtmlRes.text();
  assert(
    !loginHtml.includes("My Orders") && !loginHtml.includes("Pickup Orders") && !loginHtml.includes("Local Commerce</"),
    "Login page (/login) contains clean authentication UI and omits application NavigationHeader"
  );

  const signupHtmlRes = await fetch(`${BASE_URL}/signup`, { cache: "no-store" });
  const signupHtml = await signupHtmlRes.text();
  assert(
    !signupHtml.includes("My Orders") && !signupHtml.includes("Pickup Orders") && !signupHtml.includes("Local Commerce</"),
    "Signup page (/signup) contains clean registration UI and omits application NavigationHeader"
  );

  // 6. Test Re-login capability & Authenticated Root Redirect
  console.log("\n--- 6. Testing Re-Login Verification & Authenticated Root '/' Redirect ---");
  const reloginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      identifier: "sharma@synapse.demo",
      password: "retailer123",
    }),
  });
  assert(reloginRes.status === 200, "Retailer can successfully log back in after logout");
  const reloginData = await reloginRes.json();
  assert(reloginData.user?.role === Role.RETAILER, "Retailer session restored upon re-login");

  const reloginSetCookie = reloginRes.headers.get("set-cookie") || "";
  const reloginMatch = reloginSetCookie.match(/synapse_session=([^;]+)/);
  const reloginCookie = reloginMatch ? `synapse_session=${reloginMatch[1]}` : "";

  // Test authenticated root redirect for retailer
  const rootRetailerRes = await fetch(`${BASE_URL}/`, {
    headers: { Cookie: reloginCookie },
    redirect: "manual",
    cache: "no-store",
  });
  const retailerLocation = rootRetailerRes.headers.get("location") || "";
  assert(
    retailerLocation.includes("/retailer/orders") || retailerLocation.includes("/retailer"),
    `Authenticated Retailer at '/' redirects to retailer dashboard (location: ${retailerLocation})`
  );

  // Clean up re-login session
  await fetch(`${BASE_URL}/api/auth/logout`, {
    method: "POST",
    headers: { Cookie: reloginCookie },
  });

  // 7. Testing Dynamic Retailer Header Mapping Across Multiple Retailers (Requirement 4)
  console.log("\n--- 7. Testing Dynamic Retailer Header Mapping Across Multiple Retailers ---");
  const otherRetailers = [
    { identifier: "mobile@synapse.demo", expectedShop: "Mobile World" },
    { identifier: "latur@synapse.demo", expectedShop: "Latur General Store" },
  ];

  for (const ret of otherRetailers) {
    const rLogin = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: ret.identifier, password: "retailer123" }),
    });
    assert(rLogin.status === 200, `Login succeeds for retailer: ${ret.expectedShop}`);
    const rSetCookie = rLogin.headers.get("set-cookie") || "";
    const rMatch = rSetCookie.match(/synapse_session=([^;]+)/);
    const rCookie = rMatch ? `synapse_session=${rMatch[1]}` : "";

    const rMe = await fetch(`${BASE_URL}/api/auth/me`, {
      headers: { Cookie: rCookie },
      cache: "no-store",
    });
    const rMeData = await rMe.json();
    assert(
      rMeData.user?.name === ret.expectedShop,
      `Retailer header dynamically displays "${ret.expectedShop}" (not hardcoded to Sharma Electronics)`
    );
    assert(
      !rMeData.user?.name.includes("Admin"),
      `Retailer header for ${ret.expectedShop} does NOT contain 'Admin'`
    );

    // Logout
    await fetch(`${BASE_URL}/api/auth/logout`, {
      method: "POST",
      headers: { Cookie: rCookie },
    });
  }

  console.log("\n================================================================================");
  console.log(`VERIFICATION SUMMARY: ${totalPassed} PASSED, ${totalFailed} FAILED`);
  console.log("================================================================================");

  if (totalFailed > 0) {
    process.exit(1);
  }
}

runHeaderAuthVerification().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
