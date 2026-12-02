document.addEventListener('DOMContentLoaded', () => {
    const saveButton = document.getElementById('save');
    const status = document.getElementById('status');

    if (!saveButton || !status) return;

    saveButton.addEventListener('click', () => {
        saveButton.disabled = true;

        const email = document.getElementById("email-box").value;
        const password = document.getElementById("password-box").value;
        const confirm_password = document.getElementById("confirm-password-box").value;
        const display_name = document.getElementById("display-name-box").value;
        const avatar = document.getElementById("avatar-box").value;
        const bio = document.getElementById("bio-box").value;

        const body = {
            email: email,
            password: password,
            confirm_password: confirm_password,
            display_name: display_name,
            avatar: avatar,
            bio: bio
        }

        fetch('/profile', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(body)
        })
            .then(async (res) => {
                if (res.ok) {
                    status.style.color = 'green';
                    status.textContent = `Settings updated`;
                    saveButton.disabled = false;
                } else {
                    const json = await res.json();
                    let statusText = '';

                    if (json.password === "unmatched") statusText += "Passwords do not match";
                    if (json.avatar === "invalid") statusText += "Invalid avatar URL";

                    status.textContent = statusText.length > 0 ? statusText : "Error";

                    saveButton.disabled = false;
                }
            }).catch(error => {
                console.error('Error:', error);
                status.style.color = 'red';
                status.textContent = 'Error';
                saveButton.disabled = false;
            });
    });
});
