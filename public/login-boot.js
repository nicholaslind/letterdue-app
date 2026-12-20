(function () {
  var TOKEN_KEY = "grok-auth.bearer-token";

  function remember(data) {
    if (!data) return;
    var token = data.token || (data.session && data.session.token);
    if (!token) return;
    try {
      sessionStorage.setItem(TOKEN_KEY, token);
    } catch (e) {}
  }

  function headers() {
    var h = { "content-type": "application/json" };
    try {
      var token = sessionStorage.getItem(TOKEN_KEY);
      if (token) h.Authorization = "Bearer " + token;
    } catch (e) {}
    return h;
  }

  function goToDeskWhenSignedIn(onFail) {
    var tries = 0;
    function tick() {
      fetch("/api/auth/get-session", { credentials: "include", cache: "no-store", headers: headers() })
        .then(function (res) {
          return res.json().catch(function () {
            return null;
          });
        })
        .then(function (json) {
          tries += 1;
          remember(json);
          if (json && json.user && json.user.id) {
            try {
              sessionStorage.setItem("letterdue-signed-in", json.user.id);
            } catch (e) {}
            window.location.assign("/app");
            return;
          }
          if (tries >= 40) {
            if (onFail) onFail();
            return;
          }
          setTimeout(tick, 100);
        })
        .catch(function () {
          tries += 1;
          if (tries >= 40) {
            if (onFail) onFail();
            return;
          }
          setTimeout(tick, 100);
        });
    }
    tick();
  }

  function bind() {
    var form = document.querySelector("[data-login-form]");
    if (form && !form.getAttribute("data-bound")) {
      form.setAttribute("data-bound", "1");
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        if (form.getAttribute("data-signing") === "1") return;
        form.setAttribute("data-signing", "1");
        var filled = new FormData(form);
        var email = String(filled.get("email") || "").trim();
        var password = String(filled.get("password") || "");
        var creating = form.getAttribute("data-mode") === "create";
        if (creating) {
          form.removeAttribute("data-signing");
          return;
        }
        if (email.indexOf("@") < 0) {
          window.alert("Need a real email.");
          form.removeAttribute("data-signing");
          return;
        }
        if (password.length < 8) {
          window.alert("Password needs at least 8 characters.");
          form.removeAttribute("data-signing");
          return;
        }
        var btn = form.querySelector("[type=submit]");
        if (btn) btn.disabled = true;
        fetch("/api/auth/sign-in/email", {
          method: "POST",
          credentials: "include",
          cache: "no-store",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email: email, password: password, rememberMe: true }),
        })
          .then(function (res) {
            return res.json().catch(function () { return {}; }).then(function (json) {
              if (!res.ok) throw new Error(json.message || "Couldn’t sign in.");
              remember(json);
              try {
                sessionStorage.setItem("letterdue-signed-in", "1");
              } catch (e) {}
              goToDeskWhenSignedIn(function () {
                window.alert("Signed in but the session didn’t stick. Try again.");
                if (btn) btn.disabled = false;
                form.removeAttribute("data-signing");
              });
            });
          })
          .catch(function (err) {
            window.alert(err && err.message ? err.message : "Couldn’t sign in.");
            if (btn) btn.disabled = false;
            form.removeAttribute("data-signing");
          });
      });
    }

    document.querySelectorAll("[data-show-password]").forEach(function (eye) {
      if (eye.getAttribute("data-bound")) return;
      eye.setAttribute("data-bound", "1");
      eye.addEventListener("click", function (e) {
        e.preventDefault();
        var box = eye.closest("div");
        var input = box && box.querySelector("input[name=password]");
        if (!input) return;
        input.type = input.type === "password" ? "text" : "password";
      });
    });

    document.querySelectorAll("[data-oauth]").forEach(function (btn) {
      if (btn.getAttribute("data-bound")) return;
      btn.setAttribute("data-bound", "1");
      btn.addEventListener("click", function (e) {
        e.preventDefault();
        var providerId = btn.getAttribute("data-oauth");
        if (!providerId) return;
        btn.disabled = true;
        fetch("/api/auth/sign-in/oauth2", {
          method: "POST",
          credentials: "include",
          cache: "no-store",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ providerId: providerId, callbackURL: "/app" }),
        })
          .then(function (res) {
            return res.json().catch(function () { return {}; }).then(function (json) {
              if (json.url) {
                window.location.assign(json.url);
                return;
              }
              throw new Error(json.message || "Couldn’t open that sign-in.");
            });
          })
          .catch(function (err) {
            window.alert(err && err.message ? err.message : "Couldn’t open that sign-in.");
            btn.disabled = false;
          });
      });
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
  else bind();
})();
