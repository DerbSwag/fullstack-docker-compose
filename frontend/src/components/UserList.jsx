function UserList({ users, editingId, editName, editEmail, onStartEdit, onNameChange, onEmailChange, onUpdate, onDelete }) {
  return users.map((user) => (
    <article key={user.id} aria-label={`User ${user.id}`}>
      {editingId === user.id ? (
        <>
          <input
            aria-label="Edit name"
            type="text"
            value={editName}
            onChange={(event) => onNameChange(event.target.value)}
          />
          <input
            aria-label="Edit email"
            type="email"
            value={editEmail}
            onChange={(event) => onEmailChange(event.target.value)}
          />
          <button type="button" onClick={() => onUpdate(user.id)}>
            Save
          </button>
        </>
      ) : (
        <>
          <h2>{user.name}</h2>
          <p>{user.email}</p>
          <button type="button" onClick={() => onStartEdit(user)}>
            Edit
          </button>
          <button type="button" onClick={() => onDelete(user.id)}>
            Delete
          </button>
        </>
      )}
    </article>
  ));
}

export default UserList;
