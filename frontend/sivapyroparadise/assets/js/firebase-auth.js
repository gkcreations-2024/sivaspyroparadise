(function () {
  "use strict";

  const firebaseConfig = {
    apiKey: "AIzaSyBsnE3uvCe7bTTRNZm2BOzibm3atZszlCw",
    authDomain: "sivaspyro.firebaseapp.com",
    projectId: "sivaspyro",
    storageBucket: "sivaspyro.firebasestorage.app",
    messagingSenderId: "20712899402",
    appId: "1:20712899402:web:79fa8fd940e0ed26ec37b3",
    measurementId: "G-Z5EHHC2WGH",
  };

  if (!window.firebase) {
    console.warn("[FirebaseAuth] Firebase SDK not loaded.");
    return;
  }

  const app = window.firebase.apps.length
    ? window.firebase.app()
    : window.firebase.initializeApp(firebaseConfig);

  if (typeof window.firebase.analytics === "function") {
    try {
      window.firebase.analytics(app);
    } catch {
      // Analytics optional
    }
  }

  const auth = window.firebase.auth();

  window.sppFirebaseAuth = {
    async signInWithEmail(email, password) {
      const cred = await auth.signInWithEmailAndPassword(email, password);
      const idToken = await cred.user.getIdToken(true);
      return {
        idToken,
        email: cred.user.email || email,
      };
    },

    async signInWithGoogle() {
      const provider = new window.firebase.auth.GoogleAuthProvider();
      const cred = await auth.signInWithPopup(provider);
      const idToken = await cred.user.getIdToken(true);
      return {
        idToken,
        email: cred.user.email || cred.user.uid,
      };
    },

    async getFreshToken() {
      const user = auth.currentUser;
      if (!user) return null;
      return user.getIdToken();
    },

    async signOut() {
      try {
        await auth.signOut();
      } catch {
        // Ignore signOut errors
      }
    },
  };
})();
