export async function setupTestAdmin(baseUrl) {
  const response = await fetch(baseUrl + "/api/setup/admin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "test-admin", password: "synthetic-admin-test-password", displayName: "Test Admin" }),
  });
  if (response.status !== 201) throw new Error("Test admin setup failed: HTTP " + response.status);
  return response.json();
}
